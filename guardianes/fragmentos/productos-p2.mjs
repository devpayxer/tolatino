// 22 dic (Productos P-2; plan docs/diseno/plan/productos-p2.md) · Guardián encargoConFecha: los encargos con fecha (dinero, permisos y datos: CE, nace con su
// «al revés»). Reglas:
//   - Se cobra el 100 % al aceptar (la base no deja otra cosa) y la fecha y los plazos no cambian; el negocio contesta en 24 horas o menos.
//   - Cancelar devuelve todo una sola vez: candado antes de mirar el estado, devolución anotada en la misma transacción y una llave por encargo. Lo que se
//     cobró después de cancelar lo termina el barrido.
//   - El cupo se decide con candado (en el motor y otra vez en la base) y se cuenta; nadie guarda la cifra.
//   - El texto y la foto: quien encargó y ese negocio; el equipo no; el negocio, la foto hasta 30 días después de terminar. No salen en eventos ni avisos.
//   - Pieza 2 (Comida): un producto por encargo nunca entra como pedido de hoy; se reserva antes de retener y se guarda en la misma transacción. Aceptar deja
//     'accepted' y cobra: un «no» de la tarjeta lo deshace. «Listo» y «Entregado», desde su día. Toda cancelación de quien encargó pasa por el motor.
//   - Pieza 4 (Tiendas): un encargo no es un apartado de 3 días. Lo que va por encargo no entra por el camino de siempre; se reserva, se retiene y se guarda en
//     una transacción; los barridos de los apartados no lo vencen, no lo cobran y no tocan las existencias; entregarlo pide código o identificación y no cobra.
//   - P-2b (entrega, Comida): con el equipo del negocio, tarjeta y en la mano; nadie lo toma, sale ni se entrega sin su día, «Listo» y el cobro (panel, repartidor
//     y base); la dirección, al aceptarlo; código o foto siempre; no se repone para hoy.
//   - La foto de lo que llegó mal: solo en un encargo, de quien la pide, privada y sin usar en otra cosa; el negocio, hasta 30 días después de resolverse; ni el
//     repartidor ni los avisos la llevan; un encargo no promete reposición en Colas.
//   - «No se pudo entregar»: nadie lo recibió = todo menos envío y propina; no pudimos = todo; una vez, con el cobro bloqueado antes que la operación, con quién lo
//     dice, y con el permiso de cancelar. La foto de la ayuda se borra a su plazo si nadie más la usa.
//   - Con la cuenta borrada, lo personalizado espera a que el encargo termine y después se vacía. El alcohol nunca es por encargo.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesEncargoConFecha.cjs.
const G = "encargoConFecha";
export const NOMBRE = G;

export function encargoConFecha({ readFileSync, existsSync, falla, sinComent, ultimaFn }) {
  const E = "apps/web/lib/encargos.ts", F = "apps/web/lib/fotos-privadas.ts", B = "apps/web/lib/barrido.ts", U = "apps/web/lib/datos/purgar.ts", M = "packages/db/migrations/0543_encargos_con_fecha.sql", MD = "packages/db/mapa-de-datos.json";
  for (const f of [E, F, B, U, M, MD]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de los encargos con fecha");
  const e = sinComent(E), m = readFileSync(M, "utf8").replace(/^\s*--.*$/gm, ""), no = (f, t) => falla(G, f, 0, t);
  const fn = (n) => { const i = e.search(new RegExp(`(?:async )?function ${n}\\(`)); return i < 0 ? "" : e.slice(i, e.indexOf("\n}", i)); };
  // 26 dic · Con la definición vigente: la 1390 (F-1) volvió a crear operation_encargos_antes y leer la 0543 era mirar una que ya no corre.
  const sql = (n) => { const i = m.indexOf(`create or replace function ${n}(`); return i < 0 ? "" : m.slice(i, m.indexOf("$$", i + 1)) + ultimaFn(n); };
  const antes = (t, a, b) => t.includes(a) && t.includes(b) && t.indexOf(a) < t.indexOf(b);

  // (1) El cobro y los plazos.
  if (!/check \(cobro_pct = 100\)/.test(m)) no(M, "un encargo se cobra completo al aceptar (cobro_pct = 100, cerrado en la base)");
  if (!/new\.prep_from, new\.cancel_until, new\.modo, new\.cobro_pct, new\.clase\) is distinct from/.test(sql("operation_encargos_antes"))) no(M, "la fecha, los plazos y lo que se cobra de un encargo no cambian después de guardarlo");
  if (!/\$\{PLAZO_HORAS\("\$6::text", "\$5", "p\.prep"\)\} as resp/.test(fn("plazos")) || !/Math\.min\(24, x\.responderH\)/.test(fn("plazos"))) no(E, "plazos: el negocio contesta en 24 horas o menos (contadas con el local abierto, plazo-negocio.ts › PLAZO_HORAS), y antes de que empiece la preparación (la retención de la tarjeta dura pocos días)");

  // (2) Cancelar y devolver.
  const c = fn("cancelarEncargo"), d = fn("devolverEncargo"), b = fn("barrerEncargosSinDevolver");
  if (!/o\.user_id = \$2::uuid and exists \(select 1 from operation_encargos e where e\.operation_id = o\.id\) for update of o`/.test(c) || !antes(c, "for update of o`", "select status, cancelled_by")) no(E, "cancelarEncargo: solo el de quien encargó, y con el candado ANTES de mirar el estado");
  if (!/const p = await puedeCancelar\(c, id, userId\);\s*if \(!p\?\.puede\) return/.test(c) || !/clock_timestamp\(\) < e\.cancel_until/.test(fn("puedeCancelar"))) no(E, "cancelarEncargo: el plazo se mira dentro del candado, con la hora de ese momento");
  if (!/await deber\(c, \{ opId: id, idem: `ccx-\$\{id\}`, motivo: MOTIVO, por: "policy", actorId: userId \}\);/.test(c) || !antes(c, "await deber(c, ", "await devolverEncargo(")) no(E, "cancelarEncargo: todo lo pagado queda escrito como deuda en la misma transacción (c), con la llave ccx-<operación> y sin quedarse nada");
  if (!/const llave = `ccx-\$\{opId\}`;/.test(d) || !/await deber\(c, \{ opId, idem: llave, motivo: SOLTAR,/.test(d) || !/await saldar\(llave\)/.test(d) || /\b(?:devolverAlCancelar|devolverPago|anotarDevolucionPago)\(/.test(sinComent(E))) no(E, "devolverEncargo: una sola llave por encargo, y si ya hay una devolución con ella no se hace otra");
  if (!antes(d, "await tomarCobros(c, opId);", "status in ('cancelled', 'declined', 'expired') for no key update`") || !antes(d, "status in ('cancelled', 'declined', 'expired') for no key update`", "await deber(c, ") || !/const d: DevCancelar = L\[0\] \?\?/.test(d)) no(E, "devolverEncargo: solo de uno cerrado, con los candados, y dice lo que de verdad pasó");
  if (!/from operation_encargos e join operations o/.test(b) || !/o\.status in \('cancelled', 'declined', 'expired'\)/.test(b) || !/split_part\(r\.idem_key, '~fallida-', 1\) in \('ccx-' \|\| o\.id, 'pcx-' \|\| o\.id\)/.test(b) || !/not exists \(select 1 from refund_dues d where d\.operation_id = o\.id\)\s*and cobro_queda\(p\.id\) > 0/.test(b)) no(E, "barrerEncargosSinDevolver: solo encargos que ya no van, sin una devolución ya hecha o en camino y sin su deuda escrita (con una disputa se escribe igual y espera al banco)");
  if (!/\(await import\("\.\/encargos"\)\)\.barrerEncargosSinDevolver\(\)/.test(sinComent(B))) no(B, "el barrido termina los encargos cancelados que resultaron cobrados");

  // (3) El cupo.
  const r = fn("reservarEncargo"), t = sql("operation_encargos_antes");
  if (!antes(r, "select encargo_candado($1, $2::date)", "await dias(c, r, x.fecha, GRACIA_MIN)")) no(E, "reservarEncargo: primero el candado del día y después se cuenta el cupo");
  if (!/if \(d\?\.lleno\) return no\(/.test(r) || !/if \(!d \|\| !d\.horas\.includes\(x\.hora\)\) return no\(/.test(r)) no(E, "reservarEncargo: el servidor rechaza un día lleno y una fecha u hora que no ofrece");
  if (!antes(t, "perform encargo_candado(new.business_id, new.fecha)", "encargos_del_dia(new.business_id, new.fecha) >= tope")) no(M, "la base repite el cupo al guardar, con el candado antes de contar");
  if (!/pg_advisory_xact_lock\(/.test(sql("encargo_candado"))) no(M, "encargo_candado: el candado dura hasta el final de la transacción");

  // (4) Quién ve lo personalizado.
  const pol = m.slice(m.indexOf("create policy acceso on operation_line_encargo"), m.indexOf(";", m.indexOf("create policy acceso on operation_line_encargo")));
  if (!/alter table operation_line_encargo force row level security/.test(m) || !pol || /acceso_ve_todo|equipo/.test(pol)) no(M, "operation_line_encargo: RLS forzada y sin el equipo (quien encargó, ese negocio y el sistema)");
  const l = fn("leerPersonalizado");
  if (!/if \(neg && soloLectura\(\)\) return \[\];/.test(l) || !/then o\.business_id = \$2 else o\.user_id = \$4::uuid end/.test(l) || !/not \$3::boolean or encargo_foto_negocio\(o\.id\)/.test(l)) no(E, "leerPersonalizado: solo quien encargó o ese negocio, nada para el equipo que mira el panel, y la foto con su plazo");
  if (!/<= now\(\) - interval '30 days'/.test(ultimaFn("encargo_foto_negocio"))) no("packages/db/migrations/0551_encargo_vivo_con_fecha.sql", "encargo_foto_negocio: 30 días después de terminar, el negocio deja de ver la foto");
  const f = sinComent(F);
  if (!/case when encargo_foto_negocio\(o\.id\) then o\.business_id end, case when not exists \(select 1 from operation_encargos e where e\.operation_id = o\.id\) then o\.id end/.test(f)) no(F, "la ruta de la foto de un encargo: el negocio con su plazo y el equipo nunca");
  if (!/uploaded_by = \$2::uuid and owner_kind = 'user' and private and status = 'visible'/.test(r) || !/m\.private and m\.purged_at is null and m\.status = 'visible' and m\.uploaded_by = o\.user_id/.test(sql("operation_line_encargo_antes"))) no(E, "la foto de un encargo es privada y de quien encarga (el motor y la base)");
  for (const x of e.matchAll(/insert into (operation_events|audit_entries)[^\n]*\n?/g)) if (/texto|media|campos|foto/.test(x[0])) no(E, "lo personalizado no va en un evento ni en la auditoría");
  if (/\bavisar\w*\(/.test(e)) no(E, "el motor no avisa: quien llama avisa sin el texto ni la foto");

  // Revisión de P-2: cancelar algo cobrado devuelve dinero (dueño, «todo el panel» o «Cobros»), y un encargo que nadie cerró deja de estar vivo a los 30 días de su fecha.
  const PA = "apps/web/app/panel/acciones-apartados.ts", MV = "packages/db/migrations/0551_encargo_vivo_con_fecha.sql";
  if (!/if \(\(a\.que === "cancelarEncargo" \|\| a\.que === "cancelarPlan"\) && x\.kind !== "owner" && !x\.partes\.includes\("all"\) && !x\.partes\.includes\("pay"\)\)/.test(sinComent(PA))) no(PA, "cancelar un encargo o un plan devuelve dinero: solo el dueño, «todo el panel» o quien tiene «Cobros»");
  if (!/e\.fecha >= \(now\(\) - interval '30 days'\)::date/.test(ultimaFn("encargo_vivo")) || !/then e\.fecha < \(now\(\) - interval '30 days'\)::date/.test(ultimaFn("encargo_foto_negocio"))) no(MV, "encargo_vivo y encargo_foto_negocio: un encargo sin cerrar vence 30 días después de su fecha");
  if (!/not exists \(select 1 from rentals r where r\.damage_photo = media\.id or r\.said_photo = media\.id\)/.test(sinComent(E))) no(E, "la foto de daño de una renta no se puede usar en un encargo");

  // (5) La cuenta borrada y el alcohol.
  if (!/current_setting\('tl\.purga', true\) = 'si' and encargo_vivo\(old\.operation_id\) then return null/.test(sql("operation_line_encargo_antes")) || !/operation_line_encargo_fotos_vivas\(old\.id\)\) then return null/.test(sql("media_encargo_purga"))) no(M, "con la cuenta borrada, el texto y la foto de un encargo vivo esperan a que termine");
  if (!/not \(x\.owner_kind = 'line' and exists \(select 1 from operation_line_encargo_fotos_vivas\(x\.id\)\)\)/.test(sinComent(U))) no(U, "fotosDe: la foto de un encargo vivo no sale del almacén todavía");
  const g = (JSON.parse(readFileSync(MD, "utf8")).tablas ?? {}).operation_line_encargo?.reglas?.[0];
  if (g?.accion !== "vaciar" || g?.set?.texto !== "null" || g?.set?.media_id !== "null") no(MD, "la purga de la cuenta vacía el texto y la foto de los encargos");
  if (!/if alc then raise exception/.test(sql("item_encargo_antes")) || !/if o\.alcohol then raise exception/.test(t) || !/if \(x\.alcohol\) return no\(/.test(fn("reglasCarrito"))) no(M, "el alcohol nunca es por encargo (el producto, el carrito y la operación)");

  // (6) Pieza 2 · Comida: pedir, aceptar, su día, cancelar y los avisos.
  const PD = "apps/web/lib/pedir.ts", PS = "apps/web/lib/pedidos.ts", CI = "apps/web/lib/encargos-ciclo.ts", CN = "apps/web/lib/pedido-cancelar.ts", AP = "apps/web/app/panel/acciones-pedidos.ts", AE = "apps/web/app/panel/acciones-encargos.ts", M4 = "packages/db/migrations/0544_encargos_avisos.sql";
  for (const f2 of [PD, PS, CI, CN, AP, AE, M4]) if (!existsSync(f2)) return falla(G, f2, 0, "falta un archivo de los encargos de Comida");
  const de = (t2, n) => { const i = t2.search(new RegExp(`(?:async )?function ${n}\\(`)); return i < 0 ? "" : t2.slice(i, t2.indexOf("\n}", i)); };
  const pd = de(sinComent(PD), "crearPedido"), ps = sinComent(PS), ci = sinComent(CI);
  if (!/const deEncargo = !!p\.encargo \|\| !!\(await c\.query\(`select 1 from item_encargo where business_id = \$1 and enabled and item_id = any/.test(pd) || !/if \(!p\.encargo\) \{ await c\.query\("rollback"\)/.test(pd)) no(PD, "crearPedido: un producto por encargo lo decide la base, y sin fecha no entra (nunca «para hoy»)");
  if (!antes(pd, "await reservarEncargo(c,", "await retenerPedido(") || !antes(pd, "await guardarEncargo(c,", "await dinero.guardar();")) no(PD, "crearPedido: se reserva el día antes de retener la tarjeta y el encargo se guarda en la misma transacción");
  if (!/if \(!conTarjeta && !E\.efectivo\) \{ await c\.query\("rollback"\)/.test(pd)) no(PD, "crearPedido: en efectivo solo si el negocio lo encendió para sus encargos");
  if (!/const auto = PCM \? !pa\.peticion : !E && /.test(pd) || !/E\?\.respondBy \?\? null,/.test(pd) || !/coalesce\(\$33::timestamptz, \(select vence from z\)\)/.test(pd) || !/const deHoy = !E \|\| \(!!PCM && !PCM\.otroDia\);/.test(pd) || !/if \(deHoy\) for \(const \[id, q\] of cuenta\)/.test(pd)) no(PD, "crearPedido: un encargo no se acepta solo, lleva su plazo y no toca el inventario de hoy");
  const cp = de(ps, "cambiarPaso");
  if (!/stage = '\$\{o\.enc \? "accepted" : "preparing"\}'/.test(cp)) no(PS, "cambiarPaso: un encargo aceptado queda 'accepted'; a la cocina pasa en su día");
  if (!/'listo', clock_timestamp\(\) >= e\.prep_from, 'dia', \(clock_timestamp\(\) at time zone c\.timezone\)::date >= e\.fecha/.test(cp) || !/if \(o\.enc && paso === "listo" && !o\.enc\.listo\) return/.test(cp) || !/if \(o\.enc && paso === "entregado" && !o\.enc\.dia\) return/.test(cp)) no(PS, "cambiarPaso: «Listo» desde que empieza la preparación y «Entregado» desde su día, lo decide el servidor");
  if (!/if \(o\.enc && paso === "entregado" && await \(await import\("\.\/encargos-ciclo"\)\)\.sigueSinCobrar\(c, o\.id\)\) return \{ ok: false/.test(cp)) no(PS, "cambiarPaso: un encargo con el cobro pendiente no se marca entregado");
  if (!/if \(r\.ok && "op" in r && r\.enc && paso === "aceptar"\)/.test(cp) || !/if \(e === "rechazada"\) return \{ ok: false/.test(cp)) no(PS, "cambiarPaso: si la tarjeta dice que no, el encargo no queda aceptado");
  if (!antes(de(ps, "cancelarDelCliente"), "cancelarEncargoCliente(userId, numero", "return tx(async (c)")) no(PS, "cancelarDelCliente: un encargo lo cancela el motor, antes del camino de siempre");
  if (!/if \(\(await c\.query\(`select 1 from operation_encargos where operation_id = \$1::bigint`, \[opId\]\)\)\.rowCount\) return;/.test(de(ps, "devolver"))) no(PS, "devolver: un encargo no devuelve inventario que no descontó");
  if (!/and not \$\{POR_ENCARGO\} order by l\.id`/.test(de(ps, "lineasComoCarrito"))) no(PS, "lineasComoCarrito: «Volver a pedir» no copia un encargo sin personalizarlo otra vez");
  const cb = de(ci, "cobrarEncargo"), pr = de(ci, "prepararEncargos");
  if (!/if \(r && !r\.ok && TARJETA_NO\.has\(r\.codigo\)\)/.test(cb) || !/const TARJETA_NO = new Set\(\[\.\.\.CAPTURA_TERMINAL, "card_declined", "insufficient_funds", "expired_card", "incorrect_cvc", "authentication_required"\]\);/.test(sinComent(CI)) || !/const r = enPie \? await cobrarOperacion\(opId\) : null;/.test(cb) || !antes(cb, "for update of o`", "status = 'cancelled'") || !/if \(p\?\.st !== "held"\) return false;/.test(cb)) no(CI, "cobrarEncargo: solo cobra lo que sigue en pie, y solo un «no» del banco (nunca un error nuestro) deshace la aceptación, con el candado y con el cobro todavía retenido");
  if (!/e\.prep_from <= now\(\)/.test(pr) || !/o\.stage = 'accepted'/.test(pr) || !/for update of o skip locked/.test(pr)) no(CI, "prepararEncargos: a la cocina cuando empieza su preparación, una sola vez");
  if (/leerPersonalizado|operation_line_encargo|\btexto\b|media_id/.test(ci) || /\{(texto|foto|campo|mensaje|nota)\}/.test(readFileSync(M4, "utf8"))) no(CI, "los avisos de un encargo no llevan el texto ni la foto");
  if (!/\(await import\("\.\/encargos-ciclo"\)\)\.barrerEncargos\(\)/.test(sinComent(B))) no(B, "el barrido lleva los encargos a su día y termina los cobros pendientes");
  if (!/if \(o\.encargo && y\.st === "held"\) return \(await import\("\.\/encargos"\)\)\.devolverEncargo\(o\.id, idDe\(q\)\)/.test(sinComent(CN))) no(CN, "el negocio cancela un encargo con el cobro pendiente: si resultó cobrado, se devuelve");
  if (!/if \(p\.vivo && cents >= p\.queda\) return no\(/.test(sinComent(AP))) no(AP, "pedidoDevolver: devolver todo un encargo vivo es cancelarlo");
  if (!/accesoPanel\(id, "cat"\)/.test(sinComent(AE)) || !/if \(C\.length > CAMPOS_MAX\) return no\(/.test(sinComent(AE)) || !/entero\(p\.lead, L\.a, L\.z\)/.test(sinComent(AE))) no(AE, "la regla de un producto la guarda quien lleva «Lo que vendes», con los topes de Configuración y hasta 2 datos");

  // (7) Pieza 4 · Tiendas: el encargo es un apartado (kind 'hold') con details.como = 'encargo' y con su propio camino.
  const TA = "apps/web/lib/apartados.ts", TE = "apps/web/lib/apartados-encargo.ts", TP = "apps/web/lib/encargos-panel.ts";
  for (const f2 of [TA, TE, TP]) if (!existsSync(f2)) return falla(G, f2, 0, "falta un archivo de los encargos de Tiendas");
  const ta = sinComent(TA), te = sinComent(TE), en = de(te, "encargar"), ne = de(te, "encargoNegocio"), er = de(te, "entregarEncargo"), ap = de(ta, "apartar");
  if (!/if \(f\?\.encargo\) return \(await import\("\.\/apartados-encargo"\)\)\.encargar\(/.test(ap) || !antes(ap, "select item_id::text as id from item_encargo where enabled and item_id = any($1::bigint[])", "insert into operations") || !/if \(porEncargo\) \{[^\n]*return no\(/.test(ap)) no(TA, "apartar: lo que va por encargo lo dice la base y nunca entra por el camino de siempre (ni para hoy)");
  if (!antes(en, "pg_advisory_xact_lock(", "client_key = $2::uuid") || !antes(en, "client_key = $2::uuid", "await cob.retenerPedido(")) no(TE, "encargar: los envíos de una persona, de uno en uno, y la clave repetida se mira antes de retener");
  if (!antes(en, "await reservarEncargo(c,", "await cob.retenerPedido(") || !antes(en, "insert into operations", "await guardarEncargo(c,")) no(TE, "encargar: se reserva el día antes de retener la tarjeta y el encargo se guarda en la misma transacción");
  if (!/const r = await txConRetencion\(async \(c, gd\)/.test(en) || !antes(en, "await cob.retenerPedido(", "if (!v) await gd.tomar(suya);") || !antes(en, "if (!v) await gd.tomar(suya);", "      await gd.tomar(suya);") || !antes(en, "      await gd.tomar(suya);", "insert into operations")) no(TE, "encargar: si algo falla después de retener, la tarjeta se suelta (con un «no» y con un error)");
  if (!/const vio = montoVisto\(\{ total: f\.visto \}, \{ total: cta\.total \}\);\s*if \(!vio\.vale\) await cob\.soltarVerificacionVieja\(c, userId, f\.clave\);\s*if \(!vio\.vale\) return \{ ok: false, msg: vio\.msg, cambio: true \};/.test(en) || !antes(en, "if (!vio.vale) return {", "await cob.retenerPedido(") || !/await tasasDe\(c, f\.negocio, ids, null\)/.test(en)) no(TE, "encargar: el total con el impuesto de cada artículo es el que la persona vio, antes de retener");
  if (!/not in_store_only and age_min = 0 and not \$\{esAlcoholSql\("items"\)\}/.test(en)) no(TE, "encargar: ni alcohol ni lo que pide edad");
  if (/stock_left|devolverStock/.test(te)) no(TE, "un encargo de Tiendas no toca las existencias");
  if (!/for update of o`/.test(de(te, "conCandado")) || !/clock_timestamp\(\) >= e\.prep_from as listo/.test(de(te, "conCandado")) || !antes(ne, "await conCandado(c,", "p.puede(o)")) no(TE, "encargoNegocio: el candado antes de mirar el estado, y los plazos con la hora de ese momento");
  if (!/if \(e === "rechazada"\) return no\(/.test(ne) || !/if \(e === "cancelado"\) return no\(/.test(ne)) no(TE, "encargoNegocio: si la tarjeta dice que no, o ya lo cancelaron, no queda aceptado");
  if (!antes(er, "if (!o.dia) return no(", "status = 'done'") || !/if \(pg\?\.st === "held"\) return no\(/.test(er) || !/if \(pg\?\.st !== "captured" && pg\?\.st !== "partially_refunded"\) return no\(/.test(er)) no(TE, "entregarEncargo: desde su día y solo si ya está cobrado");
  if (!/if \(!o\.hora\) return no\(/.test(er) || !/if \(!codigo\) return no\(/.test(er) || !/if \(!k \|\| k\.n >= max\) return/.test(er) || !antes(er, "if (codigo !== k.cliente)", "status = 'done'") || !/from delivery_codes where operation_id = \$1::bigint for update/.test(er)) no(TE, "entregarEncargo: con el código de quien encargó (con sus intentos) o su identificación desde la hora");
  if (/cobrarApartado|\.cobrar\(/.test(te)) no(TE, "entregar un encargo no cobra otra vez: el cobro es de encargos-ciclo, al aceptar");
  const ci4 = de(e, "cancelarEncargoNegocio");
  if (!/o\.business_id = \$2 and exists \(select 1 from operation_encargos e where e\.operation_id = o\.id\) for update of o`/.test(ci4) || !antes(ci4, "for update of o`", "select status, cancelled_by") || !/await deber\(c, \{ opId: id, idem: `ccx-\$\{id\}`,/.test(ci4) || !/await devolverEncargo\(r\.opId/.test(ci4)) no(E, "cancelarEncargoNegocio: solo el suyo, con candado, todo de vuelta y con la misma llave ccx-<operación>");
  const ba = de(ta, "barrerApartados"), co = de(ta, "cobrarApartado"), re = de(ta, "repararApartados"), EN = "not exists (select 1 from operation_encargos e where e.operation_id = o.id)";
  if (!ba.includes(`o.stage is distinct from 'on_the_way' and ${EN}`) || !/if \(x\.enc\) \{ await \(await import\("\.\/apartados-encargo"\)\)\.soltarSinRespuesta\(x\.op\); return; \}/.test(ba)) no(TA, "barrerApartados: un encargo confirmado no vence como un apartado de 3 días, y el que nadie contestó no devuelve existencias");
  if (!co.includes(`p.status = 'held' and ${EN}`) || !/if \(x\.enc\) \{ await \(await import\("\.\/encargos"\)\)\.devolverEncargo\(x\.op, null\); return; \}/.test(re)) no(TA, "cobrarApartado y repararApartados: el cobro de un encargo es de su ciclo; el que ya no va se suelta o se devuelve");
  for (const n of ["apartadoCliente", "apartadoNegocio"]) if (!/if \(x\.encargo\) return \(await import\("\.\/apartados-encargo"\)\)\./.test(de(ta, n))) no(TA, `${n}: un encargo sigue su propio camino`);
  if (!/new\.details->>'como' = 'encargo' and new\.pay_mode = 'app' and new\.status = 'confirmed'/.test(ultimaFn("operations_codigos"))) no("packages/db/migrations", "operations_codigos: el código de un encargo de Tiendas nace al confirmarse");
  if (!/puedeEntregar: vivo && x\.dia && !\(x\.apt && x\.pst === "held"\)/.test(sinComent(TP))) no(TP, "agendaEncargos: no se ofrece entregar uno sin cobrar");

  // (8) P-2b · La entrega (Comida): qué se ofrece, con qué se paga, cuándo sale, quién ve la dirección y qué exige la base.
  const L2 = "apps/web/lib/", RC = L2 + "reparto-comun.ts", RP = L2 + "repartidor.ts", RO = L2 + "repartidor-ofertas.ts", RA = L2 + "repartidor-auto.ts", RT = L2 + "ruta.ts", ES = L2 + "encargo-salida.ts", AY = L2 + "ayuda.ts", RS = L2 + "resenas.ts", MS = "packages/db/migrations/0552_encargos_entrega.sql";
  for (const f2 of [RC, RP, RO, RA, RT, ES, AY, RS, MS]) if (!existsSync(f2)) return falla(G, f2, 0, "falta un archivo de la entrega de los encargos");
  const pt = sinComent(PD), se = de(pt, "sinEntregaEncargo"), rp = sinComent(RP), ro = sinComent(RO), ay = sinComent(AY), cuantas = (t2, x) => t2.split(x).length - 1;
  if (!/if \(modo !== "pickup" && !ent\) return no\(/.test(r) || !/modo: "pickup"/.test(te)) no(E, "reservarEncargo: con entrega solo si quien llama trae cómo entrega el negocio (Tiendas, solo para recoger)");
  if (!/if \(!x\.canal\) return no\(/.test(fn("reglasCarrito"))) no(E, "reglasCarrito: un producto que no se entrega no entra en un encargo con entrega");
  if (!/b\.who !== "team" \|\| !b\.pay_card/.test(se) || !/drive_mode, 'off'\) <> 'always'/.test(se) || !/d\.kind = 'fixed' and d\.status = 'active'/.test(se) || !/modo === "delivery" \? await sinEntregaEncargo\(c, b\) : null/.test(pd)) no(PD, "la entrega de encargos: solo con el equipo del negocio, con tarjeta y con un repartidor activo; crearPedido lo mira otra vez");
  if (!antes(pd, 'if (!conTarjeta && modo === "delivery") { await c.query("rollback")', "await retenerPedido(") || (pd.match(/      if \(modo === "delivery" && p\.entrega && typeof p\.entrega === "object" && p\.entrega\.drop === "puerta"\) \{ await c\.query\("rollback"\)/g) ?? []).length !== 2 /* el encargo y el pedido para otro día (F-1) */) no(PD, "crearPedido: la entrega de un encargo va con tarjeta y en la mano");
  if (!/let R0 = E \? null : await reglaDriveDe\(/.test(pd)) no(PD, "crearPedido: un encargo no lleva la regla de DoorDash");
  const dia = sinComent(RC).match(/export const encargoEnSuDiaSql = [\s\S]*?;\n/)?.[0] ?? "";
  if (!/not exists \(select 1 from operation_encargos ee/.test(dia) || !/in \('ready', 'on_the_way'\) and \(clock_timestamp\(\) at time zone ec\.timezone\)::date >= ee\.fecha/.test(dia)) no(RC, "encargoEnSuDiaSql: un encargo sale solo «Listo» y desde su día, con el reloj del negocio");
  for (const [f2, t2, n] of [[RP, rp, 3], [RO, ro, 3], [RA, sinComent(RA), 1], [RT, sinComent(RT), 1]]) if (cuantas(t2, "${encargoEnSuDiaSql(") < n) no(f2, `la regla del día de un encargo (encargoEnSuDiaSql) va en todo lo que lo ofrece, asigna, cuenta o enseña al repartidor (${n} aquí)`);
  if (cuantas(ro, ".noSaleAun(c, ") !== 2 || cuantas(ro, "if (sale) return { ok: false, msg: sale };") !== 2 || cuantas(rp, ".noSaleAun(c, ") !== 1 || !/if \(sale\) return \{ ok: false, msg: sale \} as const;/.test(rp)) no(RO, "ofrecer, tomar y asignar un encargo miran su día, «Listo» y el cobro");
  const pr2 = de(rp, "pasoRepartidor");
  if (!antes(pr2, 'if (o.enc && paso !== "llegue") {', "update operations set") || !antes(pr2, "if (o.enc && !probada) return", "await cerrarEntrega(") || pr2.includes("status = 'done'") || cuantas(de(rp, "cerrarEntrega"), "status = 'done'") !== 1) no(RP, "pasoRepartidor: un encargo pasa las mismas puertas que en el panel antes de escribir nada, y se entrega con código o foto");
  if (!/if \(o\.enc && o\.mode === "delivery" && \(paso === "encamino" \|\| paso === "entregado"\)\) \{ const m = await/.test(cp) || !/\(paso === "entregado" \|\| paso === "encamino"\) await/.test(cp)) no(PS, "cambiarPaso: un encargo con entrega sale y se entrega en su día, «Listo» y cobrado");
  if (!/const recorta = o\.mode === "delivery" && !o\.ve;/.test(ps) || !/telCliente: o\.mode === "delivery" \? o\.phone : null/.test(ps) || !/const VT = soloVer \? "false" : VE_TELEFONO\("o"\);/.test(ps) || !/case when \$\{VT\} then u\.phone end as phone/.test(ps) || !/o\.details\?\.to\?\.street && !recorta \?/.test(ps) || !/drop: recorta \? null :/.test(ps)) no(PS, "pedidoNegocio: la dirección, el teléfono y la nota de un encargo se ven al aceptarlo");
  if (/'street'|'apt'|o\.phone|customer_phone/.test(de(sinComent(TP), "agendaEncargos"))) no(TP, "agendaEncargos: código postal y millas, nunca la calle ni el teléfono");
  const ms = ultimaFn("encargo_motivo_salida"), op = ultimaFn("operations_encargo_entrega"), fe2 = ultimaFn("operation_encargos_entrega");
  if (!/::date < e\.fecha then 'dia'/.test(ms) || !/not in \('ready', 'on_the_way'\) then 'listo'/.test(ms) || !/p\.status in \('captured', 'partially_refunded'\)/.test(ms) || !/p\.status = 'held'\) then 'cobro'/.test(ms)) no(MS, "encargo_motivo_salida: su día, «Listo» y el cobro hecho");
  if (!/if m is not null then raise exception/.test(op) || !/new\.status = 'done' and not exists \(select 1 from delivery_proofs/.test(op)) no(MS, "la base no deja salir ni entregar un encargo sin su día, «Listo», el cobro y una prueba");
  if (!/o\.pay_mode = 'app'/.test(fe2) || !/'street', ''\) <> ''/.test(fe2) || !/'drop', ''\) = 'mano'/.test(fe2)) no(MS, "un encargo con entrega se guarda con tarjeta, dirección y en la mano");
  if (!/current_setting\('tl\.purga', true\) = 'si' and encargo_vivo\(old\.id\) then return null/.test(ultimaFn("operations_encargo_purga"))) no(MS, "con la cuenta borrada, la dirección de un encargo vivo espera a que termine");
  if (!/if \(wants === "reponer" && o\.encargo\) return no\(/.test(ay) || !/if \(h\.enc\) return no\(/.test(de(ay, "reponerEn"))) no(AY, "un encargo no se repone con un pedido para hoy: ni quien compra, ni el negocio, ni el equipo");
  if (!/o\.nollego && reason === "nollego"/.test(ay) || !/ee\.modo = 'delivery' and o\.status = 'confirmed'/.test(ay)) no(AY, "un encargo con entrega cuya franja pasó: solo «No me llegó»");
  if (!/from operation_encargos ee where ee\.operation_id = o\.id\) then o\.scheduled_at \+ interval/.test(sinComent(RS))) no(RS, "la reseña de un encargo se mide contra su franja, en su día");

  // (9) La foto de lo que llegó mal (ayuda de un encargo).
  const CO = "apps/web/app/admin/Colas.tsx", pa = de(ay, "pedirAyuda"), pn = de(ay, "ayudaPanel");
  if (!/if \(!o\.encargo \|\| !CON_FOTO\.includes\(reason\)\) return no\(/.test(pa) || !/uploaded_by = \$2::uuid and owner_kind = 'user' and private and status = 'visible' and purged_at is null and url = '\/api\/medios\/privada\/' \|\| id::text\s+and not exists \(select 1 from rentals r where r\.damage_photo = media\.id or r\.said_photo = media\.id\) for update`/.test(pa) || !antes(pa, "if (!m.rowCount) return sinFoto();", "insert into help_requests")) no(AY, "pedirAyuda: la foto, solo en un encargo que llegó mal; de quien la pide, privada, a la vista y sin usar, con candado y antes de escribir");
  if (!/set owner_kind = 'help', owner_id = \$1, sort = 0 where id = \$2::uuid and uploaded_by = \$3::uuid and owner_kind = 'user' and private/.test(pa) || !/if \(!m\.rowCount\) throw new Error\(/.test(pa)) no(AY, "pedirAyuda: la foto queda unida a su ayuda en la misma transacción, o no queda nada");
  if (!/case when not \$3::boolean and \$\{FOTO_AYUDA_NEGOCIO\} then \$\{FOTO\(\)\} end as foto/.test(pn) || !/\[numero, negocio, soloLectura\(\)\]/.test(pn)) no(AY, "ayudaPanel: la foto con su plazo, y nunca para el equipo que mira el panel");
  if (!/case when \$\{FOTO_AYUDA_NEGOCIO\} and \$\{AYUDA_DE_HOY\(\)\} then h\.business_id end, h\.operation_id from m join help_requests h/.test(f) || !/oc\.kind = 'order'\)\s+or coalesce\(h\.resolved_at, case when h\.status = 'answered' then h\.reply_at end, now\(\)\) > now\(\) - interval '30 days'\)/.test(f)) no(F, "la ruta de la foto de una ayuda: el negocio, hasta 30 días después de resolverse");
  if (/FOTO|\bfoto\b/.test(de(ay, "avisarAyuda")) || /FOTO/.test(de(ay, "ayudasNegocio"))) no(AY, "los avisos y la lista de Hoy no llevan la foto");
  if (/operation_line_encargo|leerPersonalizado|help_requests/.test(rp)) no(RP, "el repartidor no recibe lo personalizado ni la ayuda");
  if (!/h\.encargo \? E2\("Hablamos con el negocio: te va a escribir/.test(sinComent(CO))) no(CO, "la respuesta de un encargo no promete reponerlo");
  const mdf = (JSON.parse(readFileSync(MD, "utf8")).tablas ?? {}).media?.reglas?.find((x) => x.col === "uploaded_by");
  if (mdf?.accion !== "vaciar" || !/'help'/.test(mdf?.donde ?? "")) no(MD, "la purga de la cuenta se lleva la foto de una ayuda");

  // (10) P-2b (la revisión) · «No se pudo entregar»: cuánto vuelve, una sola vez, candados en orden y quién lo dice.
  {
  const NE = L2 + "encargo-no-entregado.ts", NC = L2 + "encargo-no-entregado-comun.ts", AP2 = "apps/web/app/panel/acciones-pedidos.ts", M54 = "packages/db/migrations/0554_encargos_no_entregados.sql", AC2 = L2 + "ayuda-cita.ts";
  for (const f2 of [NE, NC, AP2, M54, AC2]) if (!existsSync(f2)) return falla(G, f2, 0, "falta un archivo del cierre de un encargo que no se entregó");
  const ne = sinComent(NE), nc = sinComent(NC), h = de(ne, "noEntregado"), q4 = de(ne, "cuentaDe");
  if (!/const queda = Math\.max\(0, x\.cobrado - x\.devuelto\);\s*return m === "enc_no_llevado" \? queda : Math\.max\(0, Math\.min\(queda, queda - x\.envio - x\.propina\)\);/.test(nc)) no(NC, "vuelve: «nadie lo recibió», todo menos envío y propina; «no pudimos», todo; lo ya devuelto se resta y nunca más de lo que queda");
  if (!/y\.devuelto \+= q\.devuelto;/.test(q4) || !antes(q4, "if (candado) await c.query(`select 1 from payments where operation_id = $1::bigint and kind in ('full', 'extra') order by payments.id for update`", "await quedaDe(c, p.pid)")) no(NE, "cuentaDe: lo devuelto cuenta lo que va en camino, sumado después del candado");
  if (!antes(h, "await cuentaDe(c, o0.id, true)", "from operations o where o.id = $1::bigint for update of o`") || !antes(h, "for update of o`", 'if (o.status !== "confirmed" || o.stage !== "on_the_way") return no(') || !antes(h, 'if (o.status !== "confirmed" || o.stage !== "on_the_way") return no(', "update operations set status = 'cancelled'")) no(NE, "noEntregado: el candado del cobro, después el de la operación, y el estado mirado con los dos");
  if (!/clock_timestamp\(\) >= o\.scheduled_at as empezo/.test(h) || !antes(h, 'if (m === "enc_nadie" && !o.empezo) return no(', "update operations set")) no(NE, "«nadie lo recibió», solo desde que empieza su franja");
  if (!antes(h, "if (Number(x.visto) !== monto) return", "update operations set") || !antes(h, "from disputes where payment_id", "update operations set")) no(NE, "noEntregado: el monto confirmado es el que se devuelve, y con una disputa abierta no se toca");
  const dt = de(ne, "saldarCierre");
  if (!/const deLoCobrado = Math\.min\(monto, Math\.max\(0, p\.cobrado - p\.devuelto\)\);\s*const D = sola \? \[\] : merc \? await porDevolverCancelado\(c, o0\.id\) : deLoCobrado > 0 && p\.pid \? \[\{ paymentId: p\.pid, centavos: deLoCobrado, idem: llaveSegun\(o0\.id, o0\.kind, o0\.enc\) \}\] : \[\];\s*if \(!sola && p\.duda === "mano" && !merc && p\.pid && !nadaVuelve\) await deberResto\(c, \{ opId: o0\.id, pago: p\.pid, idem: llaveSegun\(o0\.id, o0\.kind, o0\.enc\), [^\n]*\}\);\s*else for \(const d of D\) \{\s*const an = await anotarDevolucionPago\(c, \{ \.\.\.d, por: "business", actorId: x\.userId, [^\n]*nadieMira: true \}\);\s*if \(!an\.ok\) throw new Alto\(an\.msg\);/.test(h) || !/const llaveDe = \(op: string\) => `pcx-\$\{op\}`;/.test(ne)
    || !/const llaveTienda = \(op: string\) => `anx-\$\{op\}`;/.test(ne) || !/\(kind === "hold" && !enc \? llaveTienda\(op\) : llaveDe\(op\)\)/.test(ne) || !antes(h, "if (!an.ok) throw new Alto(an.msg)", "'pedido.no_entregado'")) no(NE, "noEntregado: la devolución se anota en la transacción que cierra, con la llave del encargo; si no entra, no se cierra");
  const cuantas = (s) => (s.match(/\banotarDevolucionPago\(/g) ?? []).length; // la del cierre; lo demás es una deuda con la misma llave (saldarCierre)
  if (cuantas(h) !== 1 || cuantas(ne) !== 1 || !/const idem = llaveSegun\(op, z\.kind\);/.test(dt) || !/await deber\(c, \{ opId: op, idem,/.test(dt) || /\b(?:devolverAlCancelar|devolverOperacion|devolverPago|devolverEncargo)\(/.test(ne)) no(NE, "una sola devolución por encargo no entregado");
  if (!/'not_delivered', 'member', \$2/.test(h) || !/Lo dice \$\{q/.test(h) || !/repartidor: rep/.test(h)) no(NE, "noEntregado: el evento y la auditoría dicen quién lo dice");
  // A-1, pieza 4 · El mismo motor en lo que no es un encargo: la regla de cada uno, las tres pruebas, DoorDash, Tiendas sin «nadie» y lo que se cobra tarde.
  const NA = L2 + "nadie-abre.ts", MC = L2 + "mercado.ts";
  if (!existsSync(NA)) return falla(G, NA, 0, "falta el archivo de las tres pruebas de «nadie abre»");
  const na = sinComent(NA), mc = sinComent(MC), pr = de(na, "pruebasNadie"), av = de(na, "nadieAbre"), up = "update operations set status = 'cancelled'";
  if (!/if \(m === "enc_nadie" && regla === "normal"\) return 0;/.test(nc) || !/!o\.enc && o\.kind === "order" \? "normal" : "encargo"/.test(ne)) no(NE, "«nadie lo recibió» en comida normal no devuelve nada; los encargos y Mercados, todo menos el viaje");
  if (!antes(h, "pruebas = await pruebasNadie(c, o0.id);", "if (pruebas.faltan.length)") || !/if \(pruebas\.faltan\.length\) \{[^\n]*return \{ \.\.\.no\(/.test(h) || !antes(h, "if (pruebas.faltan.length)", up)) no(NE, "«nadie lo recibió» de lo que no es un encargo: sin las tres pruebas del repartidor, no");
  if (!antes(h, 'if (o0.kind === "hold") return no(', up) || !antes(h, "if (o.alcohol) return no(", up)) no(NE, "«nadie lo recibió» no existe en un envío de Tiendas, ni en un pedido con alcohol");
  if (!antes(h, "${CON_DOORDASH}`, [o0.id])).rowCount) return no(", up) || !/dd\.status not in \('cancelled', 'quote_rejected'\) or dd\.picked_up_at is not null/.test(ne)) no(NE, "lo que lleva o llevó DoorDash no se cierra desde aquí");
  if (!/a\.kind = 'driver_assigned'\), '-infinity'\) as desde/.test(pr) || !/e\.kind = 'driver_arrived' and e\.actor_id = r\.uid::text and e\.at >= r\.desde/.test(pr) || !/k\.caller_role = 'driver' and k\.callee_role = 'customer' and k\.caller_user = l\.uid and k\.created_at >= l\.at\s+and llamada_sono\(k\) is not null\)/.test(pr)
    || (pr.match(/m\.owner_kind = 'delivery' and m\.owner_id = l\.id::text and m\.uploaded_by = l\.uid and m\.private/g) ?? []).length !== 2 || !/if \(!r\?\.espera\)/.test(pr) || !/ll\.cuentan < LLAMADAS_NADIE/.test(pr) || !/if \(!\(r\?\.foto \|\| r\?\.nueva\)\)/.test(pr)) no(NA, "las tres pruebas son del repartidor asignado, después de su llegada");
  if (!/ESPERA_NADIE_MIN = 5;/.test(nc) || !/LLAMADAS_NADIE = 2;/.test(nc)) no(NC, "«nadie abre»: 5 minutos y 2 llamadas (decisión EA)");
  if (!antes(av, "if (p.faltan.length)", "'driver_nobody'") || /delivery_proofs|update operations/.test(na)) no(NA, "avisar «nadie abre» exige las tres, no cierra nada y su foto no es una prueba de entrega");
  if (!/nadie = NADIE_ABRIO\(o\);\s*return \{ num: o\.num, P, nadie, tope: o\.tope, t: nadie \? soloElViaje\(T0, o\.viaje\) : T0 \};/.test(mc) || !/let queda = NADIE_ABRIO\(o\) \? o\.viaje : 0;/.test(mc) || !/deja = Math\.min\(queda, hay\), falta = hay - deja;/.test(mc)) no(MC, "un pedido del mercado que nadie abrió: se cobra o se queda solo el viaje");
  if (!/if \(z\.m !== "enc_no_llevado" \|\| z\.kind === "market_order"\) return \[\];/.test(dt) || !antes(dt, "await tomarCobros(c, op)", "await deber(c, ")) no(NE, "devolverTarde: solo «no pudimos llevarlo», con los candados (la disputa la mira devolucion-sola)");
  for (const [f3, fn3] of [[AP2, "pedidoNoEntregado"], ["apps/web/app/panel/acciones-mercado.ts", "mercNoEntregado"], ["apps/web/app/panel/acciones-apartados.ts", "apartadoNoEntregado"]]) {
    const t3 = de(sinComent(f3), fn3);
    if (!/await (?:entrar\(id(?:, "ord")?\)|accesoPanel\(id, "ord"\))/.test(t3) || !/if \((a|x)\.kind !== "owner" && !\1\.partes\.includes\("all"\) && !\1\.partes\.includes\("pay"\)\) return/.test(t3) || !/negocio: (a|x)\.negocio\.id, numero: [^,]+, userId: \1\.yo\.id/.test(t3)) no(f3, `${fn3}: «Hoy y pedidos» y «Cobros», con el negocio y la persona de la sesión`);
  }
  if (!/coalesce\(o\.cancel_reason, ''\) not in \$\{NO_ENTREGA_SQL\}/.test(b)) no(E, "barrerEncargosSinDevolver: lo que se queda de un encargo que nadie recibió no se devuelve solo");
  const ac = de(sinComent(AP2), "encargoNoEntregado");
  if (!/const a = await entrar\(id, "ord"\);\s*if \(!a\) return SIN_ACCESO;/.test(ac) || !/if \(a\.kind !== "owner" && !a\.partes\.includes\("all"\) && !a\.partes\.includes\("pay"\)\) return no\(/.test(ac) || !/negocio: a\.negocio\.id, numero: [^,]+, userId: a\.yo\.id/.test(ac)) no(AP2, "encargoNoEntregado: el permiso de cancelar un pedido aceptado («Hoy y pedidos» y «Cobros»), con el negocio y la persona de la sesión");

  // (11) La foto de una ayuda de encargo también se borra a su plazo, con sus variantes, y solo si nadie más la usa.
  const pf = de(sinComent(AC2), "purgarFotosAyuda"), us = sinComent(AC2).match(/const fotoAyudaEnUso = [\s\S]*?;\n/)?.[0] ?? "";
  const de90 = sinComent(AC2).match(/const AYUDA_DE_ENCARGO = `[\s\S]*?`;/)?.[0] ?? "";
  if (!/ec\.operation_id = h\.operation_id and oc\.kind = 'order'\)/.test(de90) || !/and not exists \(select 1 from disputes d where d\.operation_id = h\.operation_id and d\.status in \('needs_response', 'under_review'\)\)/.test(de90)) no(AC2, "purgarFotosAyuda: de las fotos con ruta de permiso, solo la de un encargo, y nunca con una disputa abierta");
  if (!/or \(m\.url = '\/api\/medios\/privada\/' \|\| m\.id::text and \$\{AYUDA_DE_ENCARGO\}\)\)/.test(pf) || !/const llave = F\.llaveDeUrl\(m\.url\);/.test(pf) || !/m\.url = llave;/.test(pf) || !/anchoDeMaestra\(llave\)/.test(pf)) no(AC2, "purgarFotosAyuda: también la foto de un encargo, por su llave y con el ancho real de sus variantes");
  if (!antes(pf, "if (!llave || (await fotoAyudaEnUso(m.id, m.url))) return;", "await borrarConVariantes(") || !/r\.damage_photo = \$1::uuid or r\.said_photo = \$1::uuid/.test(us) || !/l\.media_id = \$1::uuid/.test(us) || !/o\.url = \$2 and o\.id <> \$1::uuid and o\.purged_at is null/.test(us)) no(AC2, "purgarFotosAyuda: una foto que otra cosa usa no se borra");
  }
}
