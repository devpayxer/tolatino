// Guardián reintentoNoRepite · Seguridad · S-65. Al revés: pruebas/alreves/alrevesReintentoNoRepite.cjs. De punta a punta: pruebas/e2e/reintento-no-repite.cjs y pruebas/e2e/llave-del-servidor.cjs.
const G = "reintentoNoRepite";
export const NOMBRE = G;
const L = "apps/web/lib/", A = "apps/web/app/", N = `${A}(app)/n/[id]/`;
const u = (t) => t.replace(/\s+/g, " ");
// [archivo, textos EN ESTE ORDEN dentro de la función (o del archivo), función o null, mensaje]
const ORDEN = [
  [`${L}layaway.ts`, ["export const planTomado = async", "from layaway_plans where operation_id = $1::bigint for update`"], null, "planTomado ya no toma el candado del plan antes de cobrar la cuota"],
  [`${L}layaway.ts`, ["await planTomado(c, x.op)", "const cual = cuotaValida(visto?.seq) ? visto!.seq : null;", "const pagada = cual ? await cuotaPagada(c, x.plan, cual) : null;", "if (cual && pagada) {", "if (cual && s.seq !== cual) {", "if (!vio.vale) return", "retenerPedido("], "pagarCuota", "la cuota que se cobra no es la que la pantalla estaba viendo"],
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
const CON_CLAVE = ["viajes", "fiestas-reservas", "noche-reservas", "inscripciones", "citas", "visitas", "visita-garantia", "citas-pro", "citas-salud", "visitas-inm", "evento-privado", "rentas", "planes", "reparto-envios"];
// La pantalla manda lo que veía (sin esto el servidor compara con nada).
const PANTALLAS = [
  [`${A}(app)/apartado/[num]/ApartadoEstado.tsx`, "pagarPlan(x.numero, tarjeta.pm, cuota)"], [`${A}panel/Apartados.tsx`, '{ que: "pagoTienda", cuota: p.siguiente!.seq }'],
  [`${A}admin/Transacciones.tsx`, "devolverTx(x.num, v, m, clave, x.devTot)"], [`${A}panel/Pedidos.tsx`, "pedidoDevolver(c.d.id, x.numero, cents, dv.m, k, dv.visto)"],
  [`${A}admin/Reparto9w.tsx`, "repDevolver(c.id, v, m, llave, resto)"], [`${A}admin/Repartidor360.tsx`, "repAjuste(r.id, v, m, llave, saldo.saldo)"], [`${A}admin/Repartidor360.tsx`, 'repReclamo(r.id, e ?? "", v, m, llave, saldo.saldo)'],
  [`${A}(app)/renta/[num]/RentaEstado.tsx`, 'que === "dia" ? r.due : undefined'],
];

/* La llave de lo que cobra, pide o devuelve la da y la guarda el servidor (lib/llave-servidor.ts). [motor de lib/, veces que mira si la llave se cambió, veces que la cierra]: siempre con el cliente
   de la transacción (c); un número solo sube cuando nace otra forma de pedir o cobrar. */
const MOTORES = [["apartados-encargo", 1, 1], ["apartados", 2, 2], ["citas-pro", 1, 1], ["citas-salud", 1, 1], ["citas", 1, 3], ["cobros", 1, 1], ["envios", 1, 1], ["evento-privado", 2, 2], ["fiestas-reservas", 1, 1], ["inscripciones", 1, 1], ["mayoreo", 1, 1], ["mercado", 1, 1], ["puestos", 1, 1], ["noche-reservas", 1, 1], ["patrocinio-evento", 1, 1], ["patrocinio", 1, 1], ["pedir", 1, 1], ["planes", 1, 1], ["propina-despues", 1, 1], ["rentas", 2, 2], ["soporte-equipo", 1, 0], ["repartidor-dinero", 2, 3], ["reparto-admin-vivo", 1, 1], ["reparto-envios", 1, 1], ["viajes", 1, 1], ["visitas", 1, 1], ["visita-garantia", 1, 1]];
// La pantalla la pide, la mira antes de mandar y dice qué contestó: [archivo, clase].
const DEL_SERVIDOR = [
  [`${N}pagar/Pagar.tsx`, "comida"], [`${N}mercado/PedidoMercado.tsx`, "mercado"], [`${N}apartar/Apartar.tsx`, "apartado"], [`${A}(app)/pre/[num]/apartar/ApartarPieza.tsx`, "pieza"], [`${N}rentar/Rentar.tsx`, "renta"],
  [`${A}(app)/renta/[num]/RentaEstado.tsx`, "renta_dia"], [`${N}plan/Plan.tsx`, "plan"], [`${A}(app)/mandao/Mandao.tsx`, "mandao"], [`${N}viaje/ViajeBooking.tsx`, "viaje"], [`${A}(app)/viaje/[num]/ViajeEstado.tsx`, "viaje_precio"],
  [`${N}fiesta/Booking.tsx`, "fiesta"], [`${N}cita/Booking.tsx`, "cita"], [`${N}visita/Visita.tsx`, "cita"], [`${N}visita/VisitaGarantia.tsx`, "cita"], [`${N}noche/Reservar.tsx`, "noche"], [`${N}evento-privado/PedirEvp.tsx`, "evento_privado"], [`${A}(app)/privado/[num]/EstadoEvp.tsx`, "evento_privado_ok"],
  [`${N}inscribirme/Inscribirme.tsx`, "inscripcion"], [`${N}mercado/PedidoMayoreo.tsx`, "mercado"], [`${N}Puestos.tsx`, "puesto"],
];
// Las hojas del equipo y del panel: [archivo, clase, la llamada con la llave que da].
const HOJAS = [
  [`${A}admin/Transacciones.tsx`, "devolucion_tx", "llave.mandar((clave) => conRedAdm(() => devolverTx("], [`${A}admin/SoporteAdmin.tsx`, "devolucion_caso", "llave.mandar((clave) => conRedAdm(() => sopDevolver("],
  [`${A}admin/Repartidor360.tsx`, "ajuste_rep", "suya.mandar((llave) => conRedAdm(() => repAjuste("], [`${A}admin/Repartidor360.tsx`, "reclamo_rep", "suya.mandar((llave) => conRedAdm(() => repReclamo("],
  [`${A}admin/Reparto9w.tsx`, "devolucion_tramo", "suya.mandar((llave) => conRedAdm(() => repDevolver("], [`${A}admin/DriveAdmin.tsx`, "devolucion_drive", "llave.mandar((clave) => conRedAdm(() => driveDevolver("], [`${A}admin/Reparto9w.tsx`, "cancelar_envio", "suya.mandar((llave) => conRedAdm(() => envioCancelar("],
  [`${A}panel/Pedidos.tsx`, "devolucion_pedido", "dv.k.mandar((k) => conRed(() => pedidoDevolver("], [`${A}panel/Patrocinio.tsx`, "patrocinio", ".mandar((clave) => conRed(() => patComprar("], [`${A}panel/PatrocinioEvento.tsx`, "patrocinio_evento", ".mandar((clave) => conRed(() => pevComprar("],
  [`${A}(app)/pedido/[num]/limpio/Propina.tsx`, "propina_despues", "llave.mandar((clave) => conRed(() => dejarPropinaDespues("],
];
// Lo que todavía hace su propia llave en el teléfono (no cobra ni devuelve). Lista cerrada: solo baja.
const PROPIA = [
  `${A}(app)/cita/[num]/ayuda/AyudaCita.tsx`,
  `${A}(app)/emergencia/Emergencia.tsx`,
  `${A}(app)/emergencia/EmergenciaAuto.tsx`,
  `${A}(app)/eventos/Despues.tsx`,
  `${A}(app)/n/[id]/consulta/Consulta.tsx`,
  `${A}(app)/n/[id]/pieza/Pieza.tsx`,
  `${A}(app)/n/[id]/preestimado/PreEstimado.tsx`,
  `${A}(app)/n/[id]/presupuestos/Presupuestos.tsx`,
  `${A}(app)/n/[id]/presupuestos/PresupuestosAuto.tsx`,
  `${A}(app)/n/[id]/tramite/Tramite.tsx`,
  `${A}(app)/n/[id]/ver/Visita.tsx`,
  `${A}(app)/soporte/Soporte.tsx`,
  `${A}(app)/soporte/discriminacion/Discriminacion.tsx`,
  `${A}(app)/soporte/reportar/Reportar.tsx`,
  `${A}(puerta)/puerta/Escanear.tsx`,
  `${A}(puerta)/puerta/Puerta.tsx`,
  `${A}(puerta)/puerta/sin-conexion/SinSenal.tsx`,
  `${A}admin/Colas.tsx`,
  `${A}panel/Citas.tsx`,
  `${A}panel/Envios.tsx`,
  `${A}panel/EventosPanel.tsx`,
  `${A}panel/EventosPuerta.tsx`,
  `${A}panel/PuertaPestanas.tsx`,
  `${A}repartidor/Repartidor.tsx`,
];

/* La misma llave con otro monto nunca contesta «listo», y lo que no guarda la llave en su operación contesta lo ya hecho en vez de volver a ejecutar. [archivo, textos en orden, función, mensaje] */
const MONTO = "la misma llave con otro monto contesta «listo»", YA_HECHA = "una llave que ya hizo lo suyo vuelve a ejecutar";
ORDEN.push(
  [`${L}cobros.ts`, ["for update", "if (lla && ya.pid === p.id && ya.amt !== Math.round(x.centavos)) return { ok: false, msg: otroMonto(ya.amt) };", "h.monto !== Math.round(x.total ?? x.centavos)) return { ok: false, msg: otroMonto(h.monto) };", "monto: Math.round(x.total ?? x.centavos) });"], "anotarDevolucionPago", MONTO],
  [`${L}cobros.ts`, ["if (falta < 0 || (h?.monto != null && h.monto !== n)) return { ok: false, msg: otroMonto(ya) };", "if (falta <= 0) return { ok: true", ", total: n"], "devolverOperacion", MONTO],
  [`${L}repartidor-dinero.ts`, ['if (ya) return centavos !== "resto" && centavos !== Number(ya.monto) ? { ok: false, msg: otroMonto(Number(ya.monto)) } : ya;'], "intencionDevolucionTramo", MONTO],
  [`${L}repartidor-dinero.ts`, ['const suya = x.llave.replace(/^adm-/, "")', "llaveCambiada(c, s.id, suya, clase, x.repartidor)", "l.amount_cents = $4", 'return "otraLlave" as const;', "cerrarLlave(c, s.id, suya, clase, x.repartidor,"], "asientoDelEquipo", "un ajuste contesta «listo» con la llave de otro monto o de otro repartidor"],
  [`${L}soporte-equipo.ts`, ["if (fila && cents > 0 && fila.amount !== cents)", 'fila?.status === "done"', 'llaveCambiada(c, s.id, clave, "devolucion_caso", numero)'], "resolverYDevolver", MONTO],
  [`${L}citas.ts`, ["llaveCambiada(c, userId,", "if (cambia && (await llaveHecha(c, userId, f.clave))) {", "moverHora("], "enviarCita", YA_HECHA],
  [`${L}envios.ts`, ["llaveCambiada(c, userId,", "if (await llaveHecha(c, userId, clave))", "pasarela.retener("], "aceptarPrecio", YA_HECHA],
  [`${L}evento-privado.ts`, ["llaveCambiada(c, userId,", "if (await llaveHecha(c, userId, clave))", "pasarela.retener("], "aceptarEvp", YA_HECHA],
  [`${L}rentas.ts`, ["const p = await tx(async (c)", "await tomarRenta(c, x)", "'cobro-fuera:renta:'", 'llaveCambiada(c, userId, String(clave), "renta_dia", numero)', "return CF.anotarCobro(", "toque: clave } }, c); }"], "rentaCliente", "«un día más» no mira la llave en la transacción que anota el cobro"],
  [`${L}llave-pantalla.ts`, ["if (r.ok) { if (!(await l.contesto(r)) && hecho) { avisado = true; return no(YA_EQUIPO(hecho as Hecho, tz.current)); } }"], null, "la hoja dice «listo» por algo que ya se había enseñado"],
);

export function reintentoNoRepite({ existsSync, falla, sinComent, codigo }) {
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
    if (!/pg_advisory_xact_lock\(hashtextextended\('intento:' \|\| \$1::text \|\| ':' \|\| lower\(\$2::text\), 0\)\)`, \[(quien\.)?userId, [af]\.clave\]\);[^;]{0,40}(?:const ya = \(await c\.query|const yaEntro = async \(\) => \(await c\.query[^;]+; let ya = await yaEntro\(\);)/.test(t)) falla(G, f, 0, "mira la clave sin esperar a otro envío con la misma");
  }
  for (const [f, x] of PANTALLAS) { const t = lee(f); if (t === null || !t.includes(x)) falla(G, f, 0, "la pantalla no manda lo que estaba viendo"); }
  const S = `${L}llave-servidor.ts`, s = lee(S) ?? "", pide = (x, msg) => { if (!s.includes(x)) falla(G, S, 0, msg); };
  pide("where id = $1::uuid and user_id = $2::uuid for update`, [clave, persona])).rows[0];", "llaveCambiada: toma la llave de ESA persona");
  pide("where id = $1::uuid and user_id = $2::uuid and status = 'open' and kind = $5 and ($6::text is null or subject = $6)`", "cerrarLlave: solo la abierta y de ESA persona, clase y sobre qué");
  if (!s.includes("select acceso_exigir_persona($1::uuid, 'la llave de un cobro')") || (s.match(/await deQuien\(c, persona\);/g) ?? []).length !== 3) falla(G, S, 0, "mirar o cerrar una llave exige en la base quién pide: sin declararlo, se para");
  pide('v.st === "no" || v.k !== clase || (sobre !== null && v.q !== sobre)) ? LLAVE_CAMBIO : null;', "llaveCambiada: dice que no si ya se cambió, o si es de otra clase o de otro sobre qué");
  pide("&& !(await conElBanco(c, persona, como.no)))", "darLlave: con el banco verificando un cobro de esa llave, no se cambia");
  pide("where user_id = $1::uuid and status in ('pendiente', 'verificada') and position(lower($2::text) in lower(base_idem)) > 0", "darLlave: con el banco verificando un cobro de esa llave, no se cambia");
  pide('qAcceso({ sistema: "purga-llaves" }', "la llave se lee y se escribe declarando a su persona; la purga, como sistema");
  pide("if (await enPie(c, persona, h)) return { ok: true, tz, clave: null, hecho:", "darLlave: con lo último hecho y sin ver no da llave, enseña lo que se hizo");
  pide("and kind = $2 and subject = $3 for update`, [...D, como.no])", "darLlave: antes de cambiar la llave espera a quien la tenga en uso");
  for (const [k, miran, cierran] of MOTORES) {
    const f = `${L}${k}.ts`, t = lee(f) ?? "";
    if ((t.match(/\bllaveCambiada\(c, /g) ?? []).length < miran) falla(G, f, 0, "un motor que cobra o pide no mira si la llave se cambió");
    if ((t.match(/\bcerrarLlave\(c, /g) ?? []).length < cierran || /\bcerrarLlave\((?!c, )/.test(t)) falla(G, f, 0, "un motor no cierra la llave en la transacción que lo hace");
  }
  for (const [f, k] of DEL_SERVIDOR) {
    const t = lee(f) ?? "", iL = t.indexOf("await llave.lista()"), iC = t.indexOf("await llave.contesto(r");
    if (!t.includes(`useLlave("${k}", `) || iL < 0 || (iC < 0 && !t.includes("await llave.contesto(x)")) || !t.includes("{llave.hoja}")) falla(G, f, 0, "la pantalla no pide su llave al servidor, no la mira antes de mandar o no enseña lo ya hecho");
  }
  // 31 dic (LV) · Con dos vistas en el mismo archivo (la de hoy y la de cliente.limpio), las DOS enseñan lo ya hecho.
  for (const f of ["n/[id]/pagar/Pagar.tsx", "viaje/[num]/ViajeEstado.tsx", "pre/[num]/apartar/ApartarPieza.tsx"].map((x) => `${A}(app)/${x}`))
    if (((lee(f) ?? "").match(/\{llave\.hoja\}/g) ?? []).length < 2) falla(G, f, 0, "la pantalla no pide su llave al servidor en las dos vistas: una no enseña lo ya hecho");
  for (const [f, k, x] of HOJAS) { const t = lee(f) ?? ""; if (!t.includes(`abrirLlave("${k}", `) || !t.includes(x)) falla(G, f, 0, "la hoja que mueve dinero no lleva la llave del servidor"); }
  const B = lee(`${L}boletos.ts`) ?? "", BP = `${A}(app)/eventos/pagar/[apartado]/page.tsx`;
  if (!/hashtext\('bol:' \|\| \$1\)\)`, \[holdId\]\);.*if \(h\.st === "converted" && h\.num\) \{ await c\.query\("commit"\); return \{ ok: true, numero: h\.num \}; \}/.test(B) || !(lee(BP) ?? "").includes('if (p.estado === "converted" && p.numero) redirect(`/eventos/orden/${p.numero}`);')) falla(G, `${L}boletos.ts`, 0, "los boletos: el apartado es la llave; pagado, contesta su orden");
  for (const f of codigo) if (/^apps\/web\/app\/.*\.tsx$/.test(f) && existsSync(f) && !PROPIA.includes(f) && /\buuid\(\)/.test(lee(f))) falla(G, f, 0, "una pantalla nueva hace su propia llave: pídela con useLlave o abrirLlave");
  for (const f of PROPIA) if (!/\buuid\(\)/.test(lee(f) ?? "")) falla(G, f, 0, "ya no hace su propia llave: quítala de PROPIA (la lista solo baja)");
  const i = lee(`${L}uno-por-uno.ts`);
  if (i === null || !i.includes("pg_advisory_xact_lock(hashtextextended('igual:' || $1::text || ':' || $2::text, 0))`, [que, userId])")) falla(G, `${L}uno-por-uno.ts`, 0, "el candado de lo que no lleva clave no es por persona");
}
