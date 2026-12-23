// Guardián reintentoNoRepite · Seguridad · S-65. Al revés: pruebas/alreves/alrevesReintentoNoRepite.cjs. De punta a punta: pruebas/e2e/reintento-no-repite.cjs.
const G = "reintentoNoRepite";
export const NOMBRE = G;
const L = "apps/web/lib/", A = "apps/web/app/", N = `${A}(app)/n/[id]/`;
const u = (t) => t.replace(/\s+/g, " ");
// [archivo, textos EN ESTE ORDEN dentro de la función (o del archivo), función o null, mensaje]
const ORDEN = [
  [`${L}layaway.ts`, ["if (!cuotaValida(cuota)) return NO_CUOTA;", "for update", "if (s?.seq !== cuota) {", "retenerPedido("], "pagarCuota", "la cuota que se cobra no es la que la pantalla estaba viendo"],
  [`${L}layaway.ts`, ["if (!cuotaValida(cuota)) return NO_CUOTA;", "const antes = await cuotaPagada(c, x.plan, cuota);", "if (s?.seq !== cuota) return NO_CUOTA;"], "pagoEnTienda", "«Pagó en la tienda» anota otra cuota que la que se veía"],
  [`${L}cobros.ts`, ["for update", "if (x.visto) {", "h.hecho !== x.visto.devuelto", "yaDevuelto("], "anotarDevolucionPago", "la devolución no compara lo que veía la pantalla con el cobro bloqueado"],
  [`${L}cobros.ts`, ["...(x.visto && !partes ? { visto: x.visto } : {})"], "devolverOperacion", "la devolución por partes no pasa lo que veía la pantalla"],
  [`${A}admin/acciones-tx.ts`, ["!Number.isInteger(visto)", "visto: { devuelto: visto }"], "devolverTx", "Transacciones devuelve sin lo que veía la pantalla"],
  [`${A}panel/acciones-pedidos.ts`, ["!Number.isInteger(visto)", "visto: { devuelto: visto"], "pedidoDevolver", "el panel devuelve sin lo que veía la pantalla"],
  [`${L}repartidor-dinero.ts`, ["for update", "if (visto !== undefined && visto !== Number(t.resto))"], "intencionDevolucionTramo", "la devolución de un tramo no compara lo que veía la pantalla"],
  [`${L}repartidor-dinero.ts`, ["'asiento-equipo:'", 'if (x.clase === "clawback" || x.centavos < 0) { const k = await cambioLibro(c, x, m);', "await cambioLibro(c, x, m)", "insert into driver_adjust_requests", "insert into driver_ledger"], "asientoDelEquipo", "un ajuste o un reclamo se anota sin mirar uno igual ni el saldo que se veía"],
  [`${A}admin/acciones-reparto.ts`, ["if (!vistoVale(visto))", "devolverTramo(", ", visto)"], "repDevolver", "la acción de devolver un tramo no pasa lo que veía la pantalla"],
  [`${A}admin/acciones-reparto.ts`, ["if (!vistoVale(visto))", "visto, clase:"], "repAjuste", "la acción del ajuste no pasa el saldo que se veía"],
  [`${A}admin/acciones-reparto.ts`, ["if (!vistoVale(visto))", "visto, clase:"], "repReclamo", "la acción del reclamo no pasa el saldo que se veía"],
  [`${N}pagar/Pagar.tsx`, ['leerIntento("comida"', 'guardarIntento("comida"', 'olvidarIntento("comida"'], null, "comida no guarda su intento junto al carrito"],
  [`${N}mercado/PedidoMercado.tsx`, ['leerIntento("mercado"', 'guardarIntento("mercado"', 'olvidarIntento("mercado"'], null, "mercado no guarda su intento junto al carrito"],
  [`${N}apartar/Apartar.tsx`, ['leerIntento("apartado"', 'guardarIntento("apartado"', "await mandarApartado(", 'olvidarIntento("apartado"'], null, "apartar no guarda su intento junto al carrito"],
  [`${L}intento-guardado.ts`, ["x.contenido !== JSON.stringify(contenido)", "VIVE_MS"], "leerIntento", "el intento guardado no está atado a su contenido o no caduca"],
  [`${L}rentas.ts`, ["for update", "if (fin !== undefined && fin < x.due) return { ok: true, ya: true };", "if (fin !== undefined && fin !== x.due) return no("], "rentaCliente", "«un día más» no mira la fecha que se veía"],
  [`${A}(app)/renta/[num]/acciones.ts`, ['que === "dia" &&', '? fin : undefined'], "rentaAccion", "la acción de «un día más» no exige la fecha que se veía"],
  [`${L}reservas.ts`, ["'intento:' || $1::text || ':'", "[userId, holdId]);", "if (ya) return { ok: true, numero: ya.n, ya: true };", "Se liberó la mesa"], "rsvEnviar", "la misma mesa enviada otra vez no devuelve su solicitud"],
  [`${L}envios.ts`, ['t?.st === "accepted"', 'o.status !== "pending"'], "aceptarPrecio", "aceptar otra vez el mismo precio no dice que ya está"],
  [`${L}reparto-admin-vivo.ts`, ["if (!devolver) {", "a.reason = $3", "a.after->>'llave' = $2"], "cancelarEnvioEquipo", "cancelar un envío otra vez no dice que ya está"],
  [`${L}mandao-cliente.ts`, ["await yaCancelado(x.op, userId)", "yaNo(x.opEstado)"], "cancelarMandao", "cancelar un Mandao otra vez no dice que ya está"],
  [`${L}boletos-despues.ts`, ["if (b.pend && ", "return { ya: true as const };", "if (b.pend) throw no("], "transferir", "transferir otra vez al mismo teléfono no dice que ya va en camino"],
  [`${L}boletos-despues.ts`, ["interval '10 minutes'", "if (igual) return { ya: igual.num };", "insert into operations"], "darCortesia", "una cortesía igual nace dos veces"],
  [`${A}admin/acciones-gam.ts`, ["pg_advisory_xact_lock", "from points_entries", "YA_AJUSTE(E2)", "select pts_ajustar("], "usrAjustarPuntos", "un ajuste de puntos igual entra dos veces"],
  [`${A}admin/acciones-gam.ts`, ["pg_advisory_xact_lock", "from coin_entries", "YA_AJUSTE(E2)", "select mon_ajustar("], "usrAjustarMonedas", "un ajuste de monedas igual entra dos veces"],
  [`${L}suscripcion.ts`, ["for update", "kind = 'trial_extended'", "update subscriptions set trial_ends_at"], "extenderPrueba", "una extensión igual de la prueba suma dos veces"],
  [`${L}comunidad.ts`, ['await unoPorUno(c, "publicar", userId);', "if (igual) return", "limiteDia("], "publicar", "una publicación igual nace dos veces"],
  [`${L}comunidad-hilo.ts`, ['await unoPorUno(c, "comentar", userId);', "if (igual) return", "limiteDia("], "comentar", "un comentario igual nace dos veces"],
  [`${L}evt.ts`, ['await unoPorUno(c, "evento", a.userId);', "if (igual) throw new YaNacio(", "insert into events"], "guardarEvento", "un evento nuevo igual nace dos veces"],
];
// Lo que se envía con clave y retiene: el candado del intento va justo antes de mirar si ya nació.
const CON_CLAVE = ["viajes", "fiestas-reservas", "noche-reservas", "inscripciones", "citas", "visitas", "citas-pro", "citas-salud", "visitas-inm", "evento-privado", "rentas", "planes", "reparto-envios"];
// La pantalla manda lo que veía (sin esto el servidor compara con nada).
const PANTALLAS = [
  [`${A}(app)/apartado/[num]/ApartadoEstado.tsx`, "pagarPlan(x.numero, tarjeta.pm, cuota)"], [`${A}panel/Apartados.tsx`, '{ que: "pagoTienda", cuota: p.siguiente!.seq }'],
  [`${A}admin/Transacciones.tsx`, "devolverTx(x.num, v, m, clave, x.devTot)"], [`${A}panel/Pedidos.tsx`, "pedidoDevolver(c.d.id, x.numero, cents, dv.m, dv.k, dv.visto)"],
  [`${A}admin/Reparto9w.tsx`, "repDevolver(c.id, v, m, llave, resto)"], [`${A}admin/Repartidor360.tsx`, "repAjuste(r.id, v, m, llave, saldo.saldo)"], [`${A}admin/Repartidor360.tsx`, 'repReclamo(r.id, e ?? "", v, m, llave, saldo.saldo)'],
  [`${A}(app)/renta/[num]/RentaEstado.tsx`, 'que === "dia" ? r.due : undefined'],
];

export function reintentoNoRepite({ existsSync, falla, sinComent }) {
  const cache = {}, lee = (f) => (cache[f] ??= existsSync(f) ? u(sinComent(f)) : null);
  const trozo = (t, fn) => { if (!fn) return t; const i = t.indexOf(`export async function ${fn}(`) >= 0 ? t.indexOf(`export async function ${fn}(`) : t.indexOf(`export function ${fn}(`); if (i < 0) return ""; const j = t.indexOf(" export ", i + 10); return t.slice(i, j < 0 ? undefined : j); };
  for (const [f, textos, fn, msg] of ORDEN) {
    const t = lee(f); if (t === null) { falla(G, f, 0, "falta el archivo"); continue; }
    const b = trozo(t, fn); let i = 0;
    for (const x of textos) { i = b.indexOf(x, i); if (i < 0) break; i += x.length; }
    if (i < 0) falla(G, f, 0, msg);
  }
  for (const k of CON_CLAVE) {
    const f = `${L}${k}.ts`, t = lee(f); if (t === null) { falla(G, f, 0, "falta el archivo"); continue; }
    if (!/pg_advisory_xact_lock\(hashtextextended\('intento:' \|\| \$1::text \|\| ':' \|\| lower\(\$2::text\), 0\)\)`, \[(quien\.)?userId, [af]\.clave\]\);[^;]{0,40}const ya = \(await c\.query/.test(t)) falla(G, f, 0, "mira la clave sin esperar a otro envío con la misma");
  }
  for (const [f, x] of PANTALLAS) { const t = lee(f); if (t === null || !t.includes(x)) falla(G, f, 0, "la pantalla no manda lo que estaba viendo"); }
  const i = lee(`${L}uno-por-uno.ts`);
  if (i === null || !i.includes("pg_advisory_xact_lock(hashtextextended('igual:' || $1::text || ':' || $2::text, 0))`, [que, userId])")) falla(G, `${L}uno-por-uno.ts`, 0, "el candado de lo que no lleva clave no es por persona");
}
