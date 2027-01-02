// Prueba al revés de reintentoNoRepite (Seguridad · S-65): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final todo queda limpio. Solo textos.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'reintentoNoRepite', L = 'apps/web/lib/', A = 'apps/web/app/', N = A + '(app)/n/[id]/';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [L + 'layaway.ts', 'if (cual && s.seq !== cual) {', 'if (!s) {', 'la cuota que se cobra no es la que'],
  [L + 'layaway.ts', 'if (s?.seq !== cuota) return NO_CUOTA;', 'if (!s) return NO_CUOTA;', '«Pagó en la tienda» anota otra cuota'],
  [A + '(app)/apartado/[num]/ApartadoEstado.tsx', 'pagarPlan(x.numero, tarjeta.pm, cuota)', 'pagarPlan(x.numero, tarjeta.pm, 1)', 'la pantalla no manda lo que estaba viendo'],
  [L + 'cobros.ts', 'h.hecho !== x.visto.devuelto', 'false', 'la devolución no compara lo que veía la pantalla con el cobro'],
  [L + 'cobros.ts', ', ...(x.visto && !partes ? { visto: x.visto } : {}), total: n', ', total: n', 'la devolución por partes no pasa'],
  [A + 'admin/acciones-tx.ts', ', visto: { devuelto: visto } }', ' }', 'Transacciones devuelve sin lo que veía'],
  [A + 'panel/acciones-pedidos.ts', ', visto: { devuelto: visto, kinds: ["full"] } }', ' }', 'el panel devuelve sin lo que veía'],
  [L + 'repartidor-dinero.ts', 'if (visto !== undefined && visto !== Number(t.resto))', 'if (false)', 'la devolución de un tramo no compara'],
  [L + 'repartidor-dinero.ts', "await c.query(`select pg_advisory_xact_lock(hashtext('asiento-equipo:' || $1::text))`, [x.repartidor]);", 'await c.query(`select 1`);', 'un ajuste o un reclamo se anota sin mirar'],
  [A + 'admin/acciones-reparto.ts', 'String(llave ?? ""), visto);', 'String(llave ?? ""));', 'la acción de devolver un tramo no pasa'],
  [A + 'admin/acciones-reparto.ts', 'visto, clase: "adjustment"', 'clase: "adjustment"', 'la acción del ajuste no pasa'],
  [A + 'admin/acciones-reparto.ts', 'visto, clase: "clawback"', 'clase: "clawback"', 'la acción del reclamo no pasa'],
  [N + 'pagar/Pagar.tsx', 'leerIntento("comida", biz, contenido)', 'null', 'comida no guarda su intento'],
  [N + 'mercado/PedidoMercado.tsx', 'leerIntento("mercado", o.negocio.id, contenido)', 'null', 'mercado no guarda su intento'],
  [N + 'apartar/Apartar.tsx', 'leerIntento("apartado", o.negocio.id, contenido)?.clave', 'null', 'apartar no guarda su intento'],
  [L + 'intento-guardado.ts', 'x.contenido !== JSON.stringify(contenido)', 'false', 'el intento guardado no está atado'],
  [L + 'rentas.ts', 'if (fin !== undefined && fin < x.due) return { ok: true, ya: true };', '', '«un día más» no mira la fecha'],
  [A + '(app)/renta/[num]/acciones.ts', 'typeof fin === "string" ? fin : undefined', 'undefined', 'no exige la fecha que se veía'],
  [L + 'reservas.ts', 'if (ya) return { ok: true, numero: ya.n, ya: true };', '', 'la misma mesa enviada otra vez'],
  [L + 'viajes.ts', '[userId, f.clave]); // Seguridad', '[userId, userId]); // Seguridad', 'mira la clave sin esperar a otro envío'],
  [L + 'uno-por-uno.ts', '[que, userId]', '[que, que]', 'el candado de lo que no lleva clave'],
  [L + 'envios.ts', 't?.st === "accepted"', 't?.st === "nada"', 'aceptar otra vez el mismo precio'],
  [L + 'reparto-admin-vivo.ts', '    if (!devolver) {', '    if (!devolver) return null; if (!s) {', 'cancelar un envío otra vez'],
  [L + 'mandao-cliente.ts', '(x.opEstado === "cancelled" ? await yaCancelado(x.op, userId) : null) ?? ', '', 'cancelar un Mandao otra vez'],
  [L + 'boletos-despues.ts', 'return { ya: true as const };', 'return;', 'transferir otra vez al mismo teléfono'],
  [L + 'boletos-despues.ts', 'if (igual) return { ya: igual.num };', '', 'una cortesía igual nace'],
  [L + 'suscripcion.ts', "kind = 'trial_extended' and note", "kind = 'otra' and note", 'una extensión igual de la prueba'],
  [A + 'admin/acciones-gam.ts', 'select 1 from points_entries', 'select 1 from coin_entries', 'un ajuste de puntos igual'],
  [A + 'admin/acciones-gam.ts', 'select 1 from coin_entries', 'select 1 from points_entries', 'un ajuste de monedas igual'],
  [L + 'comunidad.ts', 'await unoPorUno(c, "publicar", userId);', '', 'una publicación igual nace'],
  [L + 'comunidad-hilo.ts', 'await unoPorUno(c, "comentar", userId);', '', 'un comentario igual nace'],
  [L + 'llave-servidor.ts', 'v.st === "no" || v.k !== clase ||', 'v.st === "no" ||', 'llaveCambiada: dice que no si ya se cambió'],
  [L + 'llave-servidor.ts', 'and user_id = $2::uuid for update`', 'for update`', 'llaveCambiada: toma la llave'],
  [L + 'llave-servidor.ts', "and user_id = $2::uuid and status = 'open' and kind = $5", 'and user_id = $2::uuid and kind = $5', 'cerrarLlave: solo la abierta'],
  [L + 'llave-servidor.ts', 'if (await enPie(c, persona, h)) return', 'if (false) return', 'darLlave: con lo último hecho'],
  [L + 'llave-servidor.ts', 'and subject = $3 for update`', 'and subject = $3`', 'darLlave: antes de cambiar la llave espera'],
  [L + 'pedir.ts', 'await llaveCambiada(c,', 'await otraCosa(c,', 'un motor que cobra o pide no mira'],
  [L + 'viajes.ts', 'await cerrarLlave(c,', 'await cerrarLlave(db(),', 'un motor no cierra la llave'],
  [N + 'viaje/ViajeBooking.tsx', 'await llave.lista()', 'null', 'la pantalla no pide su llave'],
  [N + 'pagar/Pagar.tsx', '      {llave.hoja}\n', '', 'la pantalla no pide su llave'],
  [N + 'pagar/Pagar.tsx', '{V.hoja}{llave.hoja}{cartera', '{V.hoja}{cartera', 'la pantalla no pide su llave'],
  [A + 'admin/Transacciones.tsx', 'llave.mandar((clave) => conRedAdm(() => devolverTx(', 'llave.mandar(() => conRedAdm(() => devolverTx(', 'la hoja que mueve dinero no lleva'],
  [A + '(app)/eventos/pagar/[apartado]/page.tsx', 'if (p.estado === "converted" && p.numero)', 'if (p.numero === "")', 'los boletos: el apartado es la llave'],
  [N + 'noche/Reservar.tsx', 'clave = llave.clave;', 'clave = { current: uuid() };', 'una pantalla nueva hace su propia llave'],
  [N + 'pieza/Pieza.tsx', 'uuid()', '""', 'quítala de PROPIA'],
  [L + 'llave-servidor.ts', ' && !(await conElBanco(c, persona, como.no))', '', 'con el banco verificando un cobro'],
  [L + 'llave-servidor.ts', 'qAcceso({ sistema: "purga-llaves" }', 'qAcceso({ usuario: "x" }', 'la llave se lee y se escribe declarando'],
  [L + 'llave-servidor.ts', "  await deQuien(c, persona);\n  await c.query(`update", '  await c.query(`update', 'exige en la base quién pide'],
  [L + 'cobros.ts', 'if (lla && ya.pid === p.id && ya.amt !== Math.round(x.centavos))', 'if (false)', 'la misma llave con otro monto'],
  [L + 'cobros.ts', 'if (falta < 0 || (h?.monto != null && h.monto !== n))', 'if (false)', 'la misma llave con otro monto'],
  [L + 'cobros.ts', 'h.monto !== Math.round(x.total ?? x.centavos)) return', 'false) return', 'la misma llave con otro monto'],
  [L + 'repartidor-dinero.ts', 'centavos !== "resto" && centavos !== Number(ya.monto) ?', 'false ?', 'la misma llave con otro monto'],
  [L + 'repartidor-dinero.ts', 'x.llave.replace(/^adm-/, "")', 'x.llave', 'un ajuste contesta «listo»'],
  [L + 'soporte-equipo.ts', 'fila && cents > 0 && fila.amount !== cents', 'false', 'la misma llave con otro monto'],
  [L + 'citas.ts', 'if (cambia && (await llaveHecha(c, userId, f.clave))) {', 'if (false) {', 'vuelve a ejecutar'],
  [L + 'envios.ts', 'if (await llaveHecha(c, userId, clave))', 'if (false)', 'vuelve a ejecutar'],
  [L + 'evento-privado.ts', 'if (await llaveHecha(c, userId, clave))', 'if (false)', 'vuelve a ejecutar'],
  [L + 'rentas.ts', 'toque: clave } }, c);', 'toque: clave } });', 'no mira la llave en la transacción'],
  [L + 'llave-pantalla.ts', '{ avisado = true; return no(YA_EQUIPO(hecho as Hecho, tz.current)); }', '{ avisado = true; }', 'la hoja dice «listo»'],
  [L + 'visitas.ts', '{ const cb = await llaveCambiada(c, userId, f.clave, "cita", negocio); if (cb) { await c.query("rollback"); return no(cb.es, cb.en); } }', '', 'no mira si la llave se cambió'],
  [L + 'visitas.ts', 'await cerrarLlave(c, userId, f.clave, "cita", negocio, { numero });', '', 'no cierra la llave en la transacción'],
  [L + 'visita-garantia.ts', '{ const cb = await llaveCambiada(c, userId, f.clave, "cita", negocio); if (cb) return await mal(no(cb.es, cb.en)); }', '', 'no mira si la llave se cambió'],
  [L + 'visita-garantia.ts', 'await cerrarLlave(c, userId, f.clave, "cita", negocio, { numero });', '', 'no cierra la llave en la transacción'],
  [A + '(app)/n/[id]/visita/Visita.tsx', 'const sinLlave = await llave.lista();', 'const sinLlave = null;', 'la pantalla no pide su llave al servidor'],
  [L + 'evt.ts', 'await unoPorUno(c, "evento", a.userId);', '', 'un evento nuevo igual nace'],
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
