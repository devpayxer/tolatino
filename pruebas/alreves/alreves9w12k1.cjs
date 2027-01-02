// Prueba al revés del encargo 9w-12k1 (5 dic; cierre del reparto): soltar lo retenido de un tramo SOLO con el candado del tramo y nunca dentro de una
// transacción (soltarConCandadoDeTramo, ampliado), la IP del tope de links solo de X-Real-IP (linkTopePorConexion, ampliado), el tope del día de «Confirmar»
// por link (linkConfirmarTopeDia), la llave repetida de un ajuste que solo responde si es el mismo pedido (ajusteLlaveDelMismoPedido) y la incidencia que
// ya está en la cola y sube su prioridad (incidenciaSubePrioridad). Solo textos (sin base): cada caso siembra el defecto de una clase cazada y su guardián lo
// caza ([guardián] en la salida); los controles no caen; cada archivo se restaura siempre y los guardianes quedan limpios. Lo que pasa de punta a punta, en
// pruebas/e2e/seg9w12k1.cjs.
// Uso: node pruebas/alreves/alreves9w12k1.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const RD = 'apps/web/lib/repartidor-dinero.ts', MB = 'apps/web/lib/mandao-barrido.ts', MC = 'apps/web/lib/mandao-cliente.ts', O = 'apps/web/lib/repartidor-ofertas.ts',
  LI = 'apps/web/lib/link-ip.ts', LK = 'apps/web/app/envio/[token]/acciones.ts', CF = 'apps/web/lib/config.ts', AY = 'docs/ayuda/link-de-entrega.md',
  MIG = 'packages/db/migrations/0297_link_confirmar_tope_dia.sql', MIG2 = 'packages/db/migrations/1528_el_dia_del_lugar.sql', MIG270 = 'packages/db/migrations/0270_envios_mandao_tramos.sql', RA = 'apps/web/lib/repartidor-admin.ts';
// [guardián, archivo, texto, defecto, qué es, debe caer]
const casos = [
  // (1) Lo retenido de un tramo se suelta SOLO por soltarTramoConCandado, y nunca dentro de una transacción.
  ['soltarConCandadoDeTramo', RD, '  return (await soltarConCandado(tramo)).soltados;', '  return (await sinRepartidorDetalle(tramo)).soltados;', 'sinRepartidor suelta sin el candado', true],
  ['soltarConCandadoDeTramo', RD, 'quedo = u.rowCount ? "retenida" : "sigue";\n    // Sin repartidor o cancelado: lo retenido no se cobra; se suelta por la regla de las retenciones sueltas (dice lo que pasó y alerta si no se suelta).\n    if (u.rowCount && (c.st === "no_driver" || c.st === "cancelled")) { await soltarConCandado(c.tramo); quedo = "soltada"; }',
    'quedo = u.rowCount ? "retenida" : "sigue";\n    // Sin repartidor o cancelado: lo retenido no se cobra; se suelta por la regla de las retenciones sueltas (dice lo que pasó y alerta si no se suelta).\n    if (u.rowCount && (c.st === "no_driver" || c.st === "cancelled")) { await sinRepartidorDetalle(c.tramo); quedo = "soltada"; }', 'la consulta que encuentra retenido un tramo sin repartidor lo suelta sin el candado', true],
  ['soltarConCandadoDeTramo', RD, '  await B.cada(canc, (x) => `cancelado ${x}`, (x) => soltarConCandado(x));', '  await B.cada(canc, (x) => `cancelado ${x}`, sinRepartidorDetalle);', 'el barrido de pagos pasa sinRepartidorDetalle como función (sin llamarla escrita)', true],
  ['soltarConCandadoDeTramo', RD, '  return (await import("./repartidor-ofertas")).soltarTramoConCandado(tramo);', '  return sinRepartidorDetalle(tramo);', 'soltarConCandado es sinRepartidorDetalle a secas', true],
  ['soltarConCandadoDeTramo', RD, '  return (await import("./repartidor-ofertas")).soltarTramoConCandado(tramo);', '  return (await import("./repartidor-ofertas")).soltarTramoConCandado(tramo, { esperaMs: 0 });', 'el barrido de pagos no espera al candado (se rinde a la primera)', true],
  ['soltarConCandadoDeTramo', MB, '  if (dos) { const O = await import("./repartidor-ofertas"); await O.soltarTramoConCandado(dos.id, { esperaMs: O.SOLTAR_ESPERA_WEB_MS }).catch(() => null); }',
    '  if (dos) await (await import("./repartidor-dinero")).sinRepartidorDetalle(dos.id).catch(() => null);', 'trasDevolver suelta el tramo 2 sin el candado', true],
  ['soltarConCandadoDeTramo', MC, '  return O.soltarTramoConCandado(tramo, { esperaMs: O.SOLTAR_ESPERA_WEB_MS });', '  return O.soltarTramoConCandado(tramo);', 'el Mandao (una petición web) espera el candado 15 s', true],
  ['soltarConCandadoDeTramo', MC, '    await soltar(l.id).catch(() => null);', '    await (await import("./repartidor-dinero")).sinRepartidorDetalle(l.id).catch(() => null);', '«otra vez» que no pasa suelta sin el candado', true],
  ['soltarConCandadoDeTramo', MC, '    return L.map((t) => t.id);\n  });\n  if (!Array.isArray(r)) return r;', '    for (const t of L) await soltar(t.id);\n    return L.map((t) => t.id);\n  });\n  if (!Array.isArray(r)) return r;', 'cancelar por borrado suelta DENTRO de su transacción', true],
  ['soltarConCandadoDeTramo', MC, '      return { que: "sin_repartidor", tramo: busca.id };', '      await cancelarPorSistema(L, NOTA);\n      return { que: "sin_repartidor", tramo: busca.id };', 'quien envuelve el soltar (cancelarPorSistema) se llama dentro de una transacción', true],
  ['soltarConCandadoDeTramo', O, '      return await RD.sinRepartidorDetalle(t);\n    } finally {', '      return await RD.sinRepartidorDetalle(t);\n    } finally {\n      // control', 'control: un comentario dentro del candado', false],
  // (2) La IP del tope de links: solo X-Real-IP.
  ['linkTopePorConexion', LI, '  const ip = ((await headers()).get("x-real-ip") ?? "").trim();', '  const h = await headers(), ip = (h.get("x-real-ip") || h.get("x-forwarded-for")?.split(",")[0] || "").trim();', 'cae a X-Forwarded-For si falta X-Real-IP', true],
  ['linkTopePorConexion', LI, '  const ip = await ipReal(), red = ip ? redDeIp(ip) : null;', '  const ip = await (await import("./cuenta")).ipCliente(), red = ip ? redDeIp(ip) : null;', 'la IP de ipCliente (que cae a X-Forwarded-For)', true],
  // (3) El tope del día de «Confirmar» por link.
  ['linkConfirmarTopeDia', LK, '  if (!pasa) return { ok: false, msg: ESPERA_DIA };\n', '', '«Confirmar» sin el tope del día', true],
  // Revisión de 9w-12k1 · un link ya confirmado (o muerto) dice «ya no sirve», no «el tope de hoy».
  ['linkConfirmarTopeDia', LK, '  if (pasa === null) return FIN;\n', '', 'un link muerto dice «el tope de hoy»', true],
  ['linkConfirmarTopeDia', LI, 'ok === null ? null : false', 'false', 'linkConfirmarPasa no distingue el link muerto del tope', true],
  ['linkConfirmarTopeDia', LI, '    return false;\n  }\n}\nexport const ESPERA_DIA', '    return true;\n  }\n}\nexport const ESPERA_DIA', 'sin base, el tope del día se abre', true],
  ['linkConfirmarTopeDia', LI, '[createHash("sha256").update(String(token)).digest("hex")]', '[String(token)]', 'a la base va el token en claro', true],
  ['linkConfirmarTopeDia', MIG2, "  return n <= cfg_int('link_confirmar_dia');", '  return true;', 'la base cuenta pero no compara con Configuración', true],
  ['linkConfirmarTopeDia', MIG2, 'hoy_en_ciudad(k.city_id) then', 'current_date then', 'el día del servidor, no el de la ciudad del envío', true],
  ['linkConfirmarTopeDia', MIG2, 'confirm_n = case when k.confirm_day = hoy_en_ciudad(k.city_id) then k.confirm_n + 1 else 1 end', 'confirm_n = k.confirm_n + 1', 'el día nuevo no vuelve a empezar', true],
  ['linkConfirmarTopeDia', MIG2, ' and k.revoked_at is null and k.expires_at > now() and k.acted_at is null\n', ' and k.revoked_at is null\n', 'cuenta (y escribe) en un link vencido o ya usado', true],
  ['linkConfirmarTopeDia', MIG2, 'confirm_day = hoy_en_ciudad(k.city_id)\n', "confirm_day = (now() at time zone 'America/New_York')::date\n", 'el día vuelve a ser el del Este escrito a mano', true],
  ['linkConfirmarTopeDia', MIG270, '    new.city_id := (select city_id from shipments where operation_id = new.operation_id);\n    new.created_at := now();\n    if new.expires_at', '    new.created_at := now();\n    if new.expires_at', 'el link nace diciendo otra ciudad que la de su envío', true],
  ['linkConfirmarTopeDia', MIG270, '  if (new.operation_id, new.city_id, new.role, new.party_id, new.token_hash, new.created_by, new.created_at)\n     is distinct from (old.operation_id, old.city_id, old.role,', '  if (new.operation_id, new.role, new.party_id, new.token_hash, new.created_by, new.created_at)\n     is distinct from (old.operation_id, old.role,', 'la ciudad de un link ya creado se puede cambiar (el tope volvería a 1)', true],
  ['linkConfirmarTopeDia', MIG, '  new.confirm_n := 0;\n', '', 'el link nace con los intentos que mande quien lo inserta', true],
  ['linkConfirmarTopeDia', MIG, "('link_confirmar_dia', 5, 200, 30,", "('link_confirmar_dia', 5, 99999, 30,", 'el tope de Configuración sin límite', true],
  ['linkConfirmarTopeDia', CF, '  | "link_confirmar_dia";', ';', 'la clave fuera de config.ts', true],
  ['linkConfirmarTopeDia', AY, '**30 en un día**', '**30 al día**', 'la ayuda no lo dice en español', true],
  ['linkConfirmarTopeDia', LK, '  // 9w-12k1 · Y el tope del día por link', '  // 9w-12k1 · Además, el tope del día por link', 'control: otras palabras en un comentario', false],
  // (4) La llave repetida de un ajuste: solo si es el mismo pedido.
  ['ajusteLlaveDelMismoPedido', RD, '        if (t.pedido && t.mismo !== true) return "otraLlave" as const;\n', '', 'repetir la llave de OTRO pedido responde su estado', true],
  ['ajusteLlaveDelMismoPedido', RD, ' and r.amount_cents = $4 and r.requested_by = $1::uuid from driver_adjust_requests r', ' and r.requested_by = $1::uuid from driver_adjust_requests r', 'otro monto con la misma llave es «el mismo pedido»', true],
  ['ajusteLlaveDelMismoPedido', RD, ' and l.leg_id is not distinct from $5::bigint and l.created_by = $6::uuid`', ' and l.leg_id is not distinct from $5::bigint`', 'otra persona del equipo repite la llave de un asiento y le dice «listo»', true],
  ['ajusteLlaveDelMismoPedido', RD, '      else if ((await c.query(`select 1 from driver_adjust_requests r where r.idempotency_key = $1`, [`equipo:${x.llave}`])).rowCount) return "otraLlave" as const;\n', '', 'un descuento con la llave de un pedido por aprobar entra al libro', true],
  ['ajusteLlaveDelMismoPedido', RD, 'no("Esa llave ya se usó para otro pedido: no se escribió nada.', 'no("Ese ajuste ya está listo.', 'se dice «listo» con la llave de otro pedido', true],
  // (5) La incidencia que ya está en la cola sube su prioridad (y nunca baja).
  ['incidenciaSubePrioridad', RA, "do update set priority = 'alta' where excluded.priority = 'alta' and q.priority <> 'alta'`", 'do nothing`', 'el caso ya en cola se queda con su prioridad vieja', true],
  ['incidenciaSubePrioridad', RA, "do update set priority = 'alta' where excluded.priority = 'alta' and q.priority <> 'alta'`", 'do update set priority = excluded.priority`', 'un aviso normal le baja la prioridad a un caso en alta', true],
  ['incidenciaSubePrioridad', RA, '   sola sentencia (dos a la vez no se pisan).', '   sola sentencia (dos a la vez nunca se pisan).', 'control: otras palabras en un comentario', false],
];
let bien = 0, total = 0;
const correr = (g) => { try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; } catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; } };
for (const [g, f, a, b, que, cae] of casos) {
  const ruta = path.join(R, f); total++;
  if (!fs.existsSync(ruta)) { console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  const ok = r[0] === cae;
  console.log(`  ${ok ? '✓' : '✗'} ${g} ${cae ? 'al revés' : 'control'} (${f.split('/').pop()}: ${que})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`); if (ok) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
