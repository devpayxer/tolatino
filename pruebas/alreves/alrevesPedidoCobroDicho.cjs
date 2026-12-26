// Prueba al revés de pedidoCobroDicho (25 dic; guardianes/fragmentos/pedido-cobro-dicho.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final
// todo queda limpio. Solo textos (sin base). Lo que pasa de verdad en el servidor: pruebas/e2e/pedido-cobro-dicho.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'pedidoCobroDicho', L = 'apps/web/lib/', P = L + 'pedir.ts', CO = L + 'cobros.ts', RC = L + 'correo/recibos.ts', S = L + 'pedido-sin-cobro.ts', GU = L + 'guardia-retencion.ts', IT = L + 'pagos/intento-tarjeta.ts', SE = L + 'stripe-eventos.ts',
  PC = 'apps/web/app/(app)/pedido/[num]/Pedido.tsx', PP = 'apps/web/app/panel/Pedidos.tsx', RP = 'apps/web/app/repartidor/Repartidor.tsx';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [CO, 'servicio, llave: base };', 'servicio };', 'devuelve la llave'],
  [P, 'await dinero.tomar(retenido);', '', 'por la guardia'],
  [P, 'await dinero.guardar();', 'await c.query("commit");', 'por la guardia'],
  [P, 'await dinero.fallo();', 'await c.query("rollback");', 'por la guardia'],
  [P, 'if (!g.ok) { await dinero.deshacer(); return g; }', 'if (!g.ok) { await c.query("rollback"); return g; }', 'la petición que no se guarda'],
  [GU, 'query("rollback to savepoint guardia_retencion")', 'query("rollback")', 'con el candado puesto'],
  [GU, 'if (fin === "no") return suelta(mias);', 'if (fin !== "guardada") return suelta(mias);', 'solo cuando la base dice'],
  [GU, '[r.pi])).rowCount) throw', '[r.pi])).rowCount) void', 'nadie la esté soltando'],
  [CO, 'if (!x.pago && (await seGuardoMientras(pi))) return "guardada";', '', 'el otro envío la guardó'],
  [L + 'deposito-comun.ts', ", 'no_existe')`", ')`', 'son los mismos en el código'],
  [IT, 'and not exists (select 1 from payments p where p.stripe_payment_intent = i.payment_intent)', '', 'salvo lo que ya respalda'],
  [IT, "'accion')`, [f.id])).rowCount) return espera;", "'accion')`, [f.id])).rowCount) void 0;", 'un toque a la vez espera'],
  [L + 'barrido.ts', '["tarjetasSinRespuesta",', '["otra",', 'averigua los intentos'],
  [SE, 'if (op) await (await import("@/lib/correo/recibos")).reciboPedido(op);', '', 'el aviso de la pasarela'],
  [SE, 'if (op) await (await import("@/lib/pedido-sin-cobro")).decirSinCobro(op);', '', 'que canceló la pasarela'],
  [SE, 'if (vivo.rowCount) return null;', '', 'la mira el vigilante'],
  [L + 'cobro-dicho.ts', 'else if (sigue && o?.comida) await (await import("./pedido-sin-cobro")).decirSinCobro(opId);', '', 'por su camino, no dos veces'],
  [L + 'cobro-dicho.ts', 'if (!o.cita && !o.comida && !(await', 'if (!o.cita && !(await', 'por su camino, no dos veces'],
  [S, ', sin: o.st === "confirmed" && !o.camino ? NO_ENTREGUES : SIN_CONFIRMAR }', ' }', 'no le llega el monto'],
  [RC, 'if (!p0 || (p0.pago && !depositoCobrado(p0.pago.estado))) return;', 'if (!p0) return;', 'sale solo si se cobró'],
  [CO, 'if (tocada) await (await import("./correo/recibos")).reciboPedido(opId)', 'if (false) await (await import("./correo/recibos")).reciboPedido(opId)', 'manda su recibo entonces'],
  [CO, 'if (CAPTURA_TERMINAL.has(codigo)) await (await import("./pedido-sin-cobro")).decirSinCobro(opId);', '', 'a quien pidió y al negocio'],
  [S, '!== "failed") return true;', '=== "captured") return true;', 'cuando la base dice'],
  [S, ', unaVez: `ord_sin_cobro:${opId}:${o.pi}`', '', 'una sola vez'],
  [S, ', unaVez: `biz_ord_sin_cobro:${opId}:${o.pi}`', '', 'una sola vez'],
  [S, 'if (cliente === false || !negocio) return false;', '', 'cuando les quedó a los dos'],
  [L + 'barrido.ts', '["pedidosSinCobro", async () => (await import("./pedido-sin-cobro")).barrerSinCobro()],', '', 'el barrido repasa'],
  [P, 'estado: pagoDicho(o.status, pg.st, pg.fallo)!', 'estado: pg.st', 'la pantalla del pedido dice'],
  [CO, 'estado: pagoDicho(st, v.estado, codigo)!', 'estado: v.estado', 'el panel dice el cobro'],
  [PC, 'g?.estado === "held" && ["confirmed", "done"].includes(p.status)', 'g?.estado === "held" && E && p.status === "confirmed"', 'es «cobro pendiente»'],
  [PC, 'failed: E2(`NO SE PUDO COBRAR', 'fallido: E2(`NO SE PUDO COBRAR', 'el cliente ve que no se le cobró'],
  [PP, 'if (enPie && x.pago?.estado === "failed") out.push(', 'if (enc && x.pago?.estado === "failed") out.push(', 'en todo pedido'],
  [L + 'repartidor.ts', '&& ["held", "released"].includes(x.pay_status ?? "")', '&& false', 'todavía no se cobró'],
  [RP, ': x.sinCobrar ? E2(" · con tarjeta", " · by card")', '', 'el repartidor no dice'],
  [L + 'pedidos.ts', 'if (paso === "entregado" || paso === "encamino") { const m = await (await import("./pedido-sin-cobro"))', 'if (paso === "entregado") { const m = await (await import("./pedido-sin-cobro"))', 'el restaurante pregunta antes'],
  [L + 'repartidor.ts', 'noSaleSinCobro({ repartidor: userId, numero }); if (m) return { ok: false, msg: m }; }', 'noSaleSinCobro({ repartidor: userId, numero }); void m; }', 'el repartidor pregunta antes'],
  [CO, 'if (!anotado.rowCount) return { ok: false, codigo: "cambio" };', '', 'ya se cambió'],
  [L + 'drive-despacho.ts', 'if (no) return falla("sin_cobro", false, no);', '', 'el rescate de DoorDash'],
  [L + 'drive-despacho.ts', 'await cotizarYAceptar(x.id, x.op, true)', 'await cotizarYAceptar(x.id, x.op)', 'el rescate de DoorDash'],
  [L + 'pedido-tarde-comun.ts', "then 'sin_pago'", "then 'sin_salir'", 'el que cierra el reloj'],
  [L + 'otra-tarjeta.ts', 'const espera = o.kind === "order" && !cobrado;', 'const espera = false;', 'no se da por cobrada'],
  [L + 'renovar-retencion.ts', 'if (f.enviada && f.muerta) return', 'if (false) return', 'se pregunta, no se manda'],
  [L + 'renovar-retencion.ts', 'n += await soltarSobrantes();', '', 'la suelta el barrido'],
  [L + 'drive-despacho.ts', 'if (sinCobro) return falla("sin_cobro", false, sinCobro);', '', 'DoorDash pregunta antes'],
  [S, '|| (await retencionMuerta(o.id)).muerta)', '|| false)', 'no sale si el banco dijo que no'],
  [L + 'otra-tarjeta.ts', 'if (o.kind === "order") {', 'if (o.kind === "nada") {', 'se cobra al momento'],
  [L + 'otra-tarjeta.ts', 'if (!(await decideElNegocio(c, x.o.id))) return no(', 'if (false) return no(', 'cobrar en persona: la misma'],
  [L + 'otra-tarjeta.ts', '    if (v.cobrado) return no(', '    if (false) return no(', 'cobrar en persona: la misma'],
  [S, 'const o = merc ? { id, suelto: false } :', 'const o =', 'el mercado que se llevan un repartidor'],
  [L + 'pedido-cancelar.ts', 'mo.m === SIN_PAGO && !(await', 'mo.m === SIN_PAGO && false && !(await', 'se comprueba con los candados'],
  [L + 'reparto-comun.ts', "${a}.pay_mode in ('local', 'entrega') then 0 else", "${a}.pay_mode in ('local') then 0 else", 'en persona el pedido va sin los cargos'],
  [L + 'otra-tarjeta.ts', 'as vale, o.total_cents - o.service_fee_cents - o.small_order_fee_cents as total,', 'as vale, o.total_cents as total,', 'lo que se manda a cobrar en persona'],
  [L + 'repartidor.ts', 'o.pay_mode as pay, ${totalPagaSql("o")} as total,', 'o.pay_mode as pay, o.total_cents as total,', 'el repartidor lee lo que se paga'],
  [L + 'cobro-dicho.ts', 'enc = antes && o.encargo;', 'enc = false;', 'el encargo que ya no se puede cobrar'],
  [L + 'soporte-equipo.ts', 'else o.total_cents end) - ${cargosQuitadosSql("o")} as optot,', 'else o.total_cents end) as optot,', 'Soporte (el equipo) lee lo que se paga'],
  [L + 'admin-buscar.ts', 'total: x.total == null ? null : x.total - x.quitados', 'total: x.total', 'el buscador del equipo lee lo que se paga'],
  [L + 'admin-colas.ts', 'h.total = h.total - h.quitados;', '', 'la cola de Ayuda del equipo lee lo que se paga'],
  [L + 'admin-negocio-oper.ts', 'else o.total_cents end), 0) - ${cargosQuitadosSql("o")} end as total,', 'else o.total_cents end), 0) end as total,', 'en el Super Admin lee lo que se paga'],
  [L + 'entrega-tarde.ts', 'coalesce(${totalPagaSql("o")}, 0) as total, extract(epoch', 'coalesce(o.total_cents, 0) as total, extract(epoch', 'lo que no se ha entregado lee lo que se paga'],
  [L + 'sin-recoger.ts', 'coalesce(${totalPagaSql("o")}, 0) as total,', 'coalesce(o.total_cents, 0) as total,', 'lo que nadie recoge lee lo que se paga'],
  [L + 'datos/exportar.ts', 'else o.total_cents end - ${cargosQuitadosSql("o")} end) filter', 'else o.total_cents end end) filter', 'el archivo de clientes del negocio lee lo que se paga'],
  [L + 'mi-cuenta.ts', 'else o.total_cents end - ${cargosQuitadosSql("o")} as total,', 'else o.total_cents end as total,', '«Mis pedidos» lee lo que se paga'],
  [L + 'pedidos.ts', 'marca: null, ultimos4: null, estado', 'marca: null, estado', 'no sale del servidor'],
  [L + 'pedidos.ts', 'cxNeg: x.cxNeg && { m: x.cxNeg.m, t: x.cxNeg.t, dinero: "" }, noEntrega: null', 'noEntrega: null', 'no sale del servidor'],
  [L + 'pedidos.ts', 'dinero: "" }, noEntrega: null', 'dinero: "" }', 'no sale del servidor'],
  [L + 'pedidos.ts', 'cierreTarde: x.cierreTarde && { ...x.cierreTarde, dinero: { es: "", en: "" } }, ', '', 'no sale del servidor'],
  ['apps/web/app/panel/acciones-pedidos.ts', 'cobro: conCobros || r.cobro === "efectivo" ? r.cobro : "nodicho"', 'cobro: r.cobro', 'no le cuenta a quien no lleva Cobros'],
  ['apps/web/app/panel/acciones-pedidos.ts', 'if (r.soltada && !conCobros) return { ok: true };', '', 'no le cuenta a quien no lleva Cobros'],
  [PP, 'if (!x.cxNeg.dinero) { out.push(', 'if (false) { out.push(', 'ni que no se devolvió nada'],
  [L + 'pedidos.ts', 'tl: x.tl.filter((e) => !e.cobro), pago:', 'pago:', 'no sale del servidor'],
  ['apps/web/app/panel/[id]/[[...r]]/page.tsx', '!puedeParte(acc.partes, "pay") ? sinLoDeCobros(x) : x', 'false ? sinLoDeCobros(x) : x', 'recorta lo del cobro según el permiso'],
  [PP, 't: !tieneCobros(c) ? E2("El pago todavía', 't: false ? E2("El pago todavía', 'no dice el monto ni que la tarjeta falló'],
  [L + 'otra-tarjeta.ts', 'monto: usd(r.falto), sigue:', 'monto: m, sigue:', 'dice lo que falló'],
  ['apps/web/app/panel/acciones-pedidos.ts', 'a.partes.includes("pay")) return no("Cobrar en persona', 'true) return no("Cobrar en persona', 'pide el permiso de Cobros'],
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
